import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { UserResponse } from '../../shared/types/auth.types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UserResponse => {
    const request = ctx.switchToHttp().getRequest<{ user: UserResponse }>();
    return request.user;
  },
);
