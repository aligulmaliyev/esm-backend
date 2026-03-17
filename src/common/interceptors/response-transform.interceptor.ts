import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class ResponseTransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((responseData: unknown) => {
        // null / undefined
        if (responseData === null || responseData === undefined) {
          return { data: null };
        }

        // Already wrapped — has a 'data' key → pass through unchanged
        if (
          typeof responseData === 'object' &&
          responseData !== null &&
          'data' in responseData
        ) {
          return responseData;
        }

        // Primitive or plain object without 'data' key → wrap
        return { data: responseData };
      }),
    );
  }
}
