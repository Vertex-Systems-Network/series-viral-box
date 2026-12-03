import { proxyAdminRoute } from '../../../admin-proxy.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = proxyAdminRoute;
export const HEAD = proxyAdminRoute;
export const POST = proxyAdminRoute;
