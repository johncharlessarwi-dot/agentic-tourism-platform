import {describe,it,expect} from 'vitest';
import config from '../next.config';
describe('security headers',()=>{
 it('protects all routes with browser hardening',async()=>{
  const rules=await config.headers?.();
  const headers=rules?.[0]?.headers ?? [];
  expect(headers).toEqual(expect.arrayContaining([{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'}]));
  expect(headers.some(h=>h.key==='Referrer-Policy')).toBe(true);
 });

 it('enforces HTTPS and isolates cross-origin browsing contexts',async()=>{
  const rules=await config.headers?.();
  const headers=rules?.[0]?.headers ?? [];
  expect(headers).toContainEqual({key:'Strict-Transport-Security',value:'max-age=31536000; includeSubDomains'});
  expect(headers).toContainEqual({key:'Cross-Origin-Opener-Policy',value:'same-origin'});
  expect(headers).toContainEqual({key:'X-Permitted-Cross-Domain-Policies',value:'none'});
  expect(headers).toContainEqual({key:'X-DNS-Prefetch-Control',value:'off'});
 });

});
