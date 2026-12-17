import { CacheInterceptor } from '@nestjs/cache-manager';
import { ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../decorators.js';

function normalizeUrl(raw: string): string {
  const [path, queryString = ''] = raw.split('?', 2);
  if (!queryString) return path;
  const params = new URLSearchParams(queryString);
  params.sort();
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

@Injectable()
export class ScopedHttpCacheInterceptor extends CacheInterceptor {
  protected trackBy(context: ExecutionContext): string | undefined {
    if (context.getType() !== 'http') return undefined;

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    if (request.method !== 'GET') return undefined;

    // Streams and raw response handlers must never be buffered by the cache.
    const path = request.path ?? '';
    const accept = String(request.headers?.accept ?? '');
    if (
      path.endsWith('/events') ||
      path.endsWith('/content') ||
      accept.includes('text/event-stream')
    ) {
      return undefined;
    }

    const user = request.user;
    const principal = user ? `user:${user.id}:role:${user.role}` : 'anon';
    const branchScope = user?.allBranches
      ? 'branch:all'
      : user?.activeBranchId
        ? `branch:${user.activeBranchId}`
        : user?.branchIds?.length
          ? `branch:${[...user.branchIds].sort().join(',')}`
          : 'branch:none';

    return `http:${principal}:${branchScope}:${normalizeUrl(request.originalUrl ?? request.url)}`;
  }
}
