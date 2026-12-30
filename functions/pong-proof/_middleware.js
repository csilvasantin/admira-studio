import {hasSession} from '../_auth.js';
export async function onRequest({request,env,next}) {
  if (!(await hasSession(request,env))) return new Response('Login required / Inicia sesión',{
    status:401,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}});
  const response=await next();
  const headers=new Headers(response.headers);
  headers.set('Cache-Control','private, no-store'); headers.set('X-Robots-Tag','noindex, nofollow');
  return new Response(response.body,{status:response.status,headers});
}
