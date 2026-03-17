import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError, EntityNotFoundError } from 'typeorm';

const isDev = process.env.NODE_ENV !== 'production';

interface ErrorInfo {
  status: number;
  error: string;
  message: string;
  details?: Record<string, unknown>;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const errorInfo = this.extractError(exception, request);

    // ── Console log — ALWAYS detailed ─────────────────────────────────────────
    if (errorInfo.status >= 500) {
      this.logger.error(
        `❌ ${errorInfo.status} ${request.method} ${request.url}`,
        JSON.stringify(
          {
            ...errorInfo,
            body: request.body as unknown,
            query: request.query,
            params: request.params,
            userId:
              (request as Request & { user?: { id?: string } }).user?.id ??
              'anonymous',
          },
          null,
          2,
        ),
      );
      if (exception instanceof Error) {
        this.logger.error(exception.stack ?? '');
      }
    } else {
      this.logger.warn(
        `⚠ ${errorInfo.status} ${request.method} ${request.url} → ${errorInfo.message}`,
      );
      if (errorInfo.details) {
        this.logger.warn(JSON.stringify(errorInfo.details, null, 2));
      }
    }

    // ── API Response ───────────────────────────────────────────────────────────
    // Development: full details in response
    // Production:  safe message only
    response.status(errorInfo.status).json(
      isDev
        ? {
            statusCode: errorInfo.status,
            error: errorInfo.error,
            message: errorInfo.message,
            details: errorInfo.details,
            path: request.url,
            method: request.method,
            timestamp: new Date().toISOString(),
          }
        : {
            statusCode: errorInfo.status,
            message: errorInfo.message,
            path: request.url,
            timestamp: new Date().toISOString(),
          },
    );
  }

  private extractError(exception: unknown, request: Request): ErrorInfo {
    // ── 1. NestJS HttpException (validation, auth, forbidden, not found) ──────
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as Record<string, unknown>;

        // class-validator produces an array of messages
        if (Array.isArray(resp['message'])) {
          const messages = resp['message'] as string[];
          const fieldErrors = messages.reduce<Record<string, string[]>>(
            (acc, msg) => {
              const field = msg.split(' ')[0];
              if (!acc[field]) acc[field] = [];
              acc[field].push(msg);
              return acc;
            },
            {},
          );

          return {
            status,
            error: (resp['error'] as string | undefined) ?? 'ValidationError',
            message: `Validation xətası: ${messages.length} sahə düzəldilməlidir`,
            details: {
              fields: messages,
              fieldErrors,
              hint: 'Göndərdiyiniz body-ni yoxlayın. Hər sahənin tipi və tələbləri Swagger-da (/api/docs) göstərilir.',
            },
          };
        }

        // forbidNonWhitelisted — unknown field rejected
        const msgStr =
          typeof resp['message'] === 'string' ? resp['message'] : '';
        if (msgStr.includes('should not exist')) {
          const fieldMatch = msgStr.match(/property (\w+) should not exist/);
          return {
            status,
            error: 'UnknownFieldError',
            message: msgStr,
            details: {
              rejectedField: fieldMatch?.[1] ?? 'unknown',
              hint: `"${fieldMatch?.[1] ?? 'unknown'}" sahəsi bu endpoint üçün qəbul olunmur. DTO-ya əlavə edin və ya göndərməyin.`,
              acceptedFields:
                'Swagger-da (/api/docs) bu endpoint-in qəbul etdiyi sahələrə baxın.',
              sentBody: request.body as unknown,
              sentQuery:
                Object.keys(request.query).length > 0
                  ? request.query
                  : undefined,
            },
          };
        }

        // Generic HttpException with object response
        return {
          status,
          error: (resp['error'] as string | undefined) ?? exception.name,
          message: msgStr || exception.message,
          details: typeof resp === 'object' ? resp : undefined,
        };
      }

      // String exception response
      return {
        status,
        error: exception.name,
        message:
          typeof exceptionResponse === 'string'
            ? exceptionResponse
            : exception.message,
        details: undefined,
      };
    }

    // ── 2. TypeORM QueryFailedError ────────────────────────────────────────────
    if (exception instanceof QueryFailedError) {
      const err = exception as QueryFailedError & {
        driverError?: {
          message?: string;
          hint?: string;
          column?: string;
          table?: string;
          detail?: string;
          code?: string;
        };
      };
      const driverMsg = err.driverError?.message ?? err.message;
      const hint = err.driverError?.hint;
      const column = err.driverError?.column;
      const table = err.driverError?.table;
      const detail = err.driverError?.detail;
      const code = err.driverError?.code;

      // Unique constraint violation (23505)
      if (code === '23505') {
        const match = detail?.match(/Key \((.+?)\)=\((.+?)\)/);
        return {
          status: HttpStatus.CONFLICT,
          error: 'DuplicateError',
          message: match
            ? `"${match[2]}" artıq istifadə olunur (${match[1]} sahəsi unikal olmalıdır)`
            : 'Bu qeyd artıq mövcuddur',
          details: isDev
            ? {
                column: match?.[1],
                value: match?.[2],
                table,
                driverMessage: driverMsg,
              }
            : undefined,
        };
      }

      // Foreign key violation (23503)
      if (code === '23503') {
        return {
          status: HttpStatus.BAD_REQUEST,
          error: 'ForeignKeyError',
          message: 'Əlaqəli qeyd tapılmadı. ID-nin düzgün olduğunu yoxlayın.',
          details: isDev
            ? { detail, table, driverMessage: driverMsg }
            : undefined,
        };
      }

      // Column doesn't exist
      if (driverMsg?.includes('does not exist')) {
        return {
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          error: 'ColumnError',
          message: 'Database sorğu xətası — sütun tapılmadı',
          details: isDev
            ? {
                driverMessage: driverMsg,
                hint,
                query: err.query?.substring(0, 300),
                fix: 'QueryBuilder-da sütun adını yoxlayın. SnakeNamingStrategy istifadə olunursa snake_case, olunmursa camelCase olmalıdır.',
              }
            : undefined,
        };
      }

      // Enum type mismatch
      if (driverMsg?.includes('invalid input value for enum')) {
        const enumMatch = driverMsg.match(
          /invalid input value for enum (\w+): "(.+?)"/,
        );
        return {
          status: HttpStatus.BAD_REQUEST,
          error: 'EnumError',
          message: enumMatch
            ? `"${enumMatch[2]}" dəyəri "${enumMatch[1]}" üçün keçərli deyil`
            : 'Enum dəyəri yanlışdır',
          details: isDev
            ? {
                driverMessage: driverMsg,
                hint: 'Göndərdiyiniz dəyərin enum-da olduğunu yoxlayın. Swagger-da qəbul olunan dəyərlərə baxın.',
              }
            : undefined,
        };
      }

      // Generic query error
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        error: 'DatabaseError',
        message: 'Database sorğu xətası',
        details: isDev
          ? {
              driverMessage: driverMsg,
              hint,
              column,
              table,
              detail,
              code,
              query: err.query?.substring(0, 300),
            }
          : undefined,
      };
    }

    // ── 3. TypeORM EntityNotFoundError ────────────────────────────────────────
    if (exception instanceof EntityNotFoundError) {
      return {
        status: HttpStatus.NOT_FOUND,
        error: 'NotFoundError',
        message: 'Axtarılan qeyd tapılmadı',
        details: isDev ? { entityError: exception.message } : undefined,
      };
    }

    // ── 4. SyntaxError (malformed JSON body) ──────────────────────────────────
    if (
      exception instanceof SyntaxError &&
      (exception as SyntaxError & { status?: number }).status === 400
    ) {
      return {
        status: HttpStatus.BAD_REQUEST,
        error: 'JsonParseError',
        message: 'Göndərilən JSON formatı yanlışdır',
        details: isDev
          ? {
              parseError: exception.message,
              hint: 'Request body-nin valid JSON olduğunu yoxlayın. Content-Type: application/json header-i var?',
            }
          : undefined,
      };
    }

    // ── 5. TypeError (null access, undefined property, etc.) ─────────────────
    if (exception instanceof TypeError) {
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        error: 'TypeError',
        message: 'Daxili xəta — null/undefined dəyər',
        details: isDev
          ? {
              typeError: exception.message,
              stack: exception.stack?.split('\n').slice(0, 5),
              hint: 'Service-də null check əlavə edin. Ola bilsin ki DB-dən null dəyər gəlir.',
            }
          : undefined,
      };
    }

    // ── 6. Generic Error ──────────────────────────────────────────────────────
    if (exception instanceof Error) {
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        error: exception.constructor.name,
        message: isDev ? exception.message : 'Daxili server xətası',
        details: isDev
          ? { stack: exception.stack?.split('\n').slice(0, 8) }
          : undefined,
      };
    }

    // ── 7. Unknown ────────────────────────────────────────────────────────────
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'UnknownError',
      message: 'Naməlum xəta baş verdi',
      details: isDev ? { raw: String(exception) } : undefined,
    };
  }
}
