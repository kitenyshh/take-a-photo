import {cookies} from 'next/headers';
import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {db} from './db';
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export function passwordHash(p:string){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,64).toString('hex')}
export function verify(p:string,h:string){const [salt,key]=h.split(':');const a=Buffer.from(key,'hex');const b=scryptSync(p,salt,64);return a.length===b.length&&timingSafeEqual(a,b)}
export async function user(){const t=(await cookies()).get('photo_session')?.value;if(!t)return null;const s=await db.session.findUnique({where:{token:hash(t)},include:{user:{include:{profile:true}}}});return s&&s.expires>new Date()?s.user:null}
export async function login(id:string){const t=randomBytes(32).toString('hex');const expires=new Date(Date.now()+7*86400000);await db.session.create({data:{token:hash(t),userId:id,expires}});(await cookies()).set('photo_session',t,{httpOnly:true,sameSite:'lax',secure:process.env.APP_ORIGIN?.startsWith('https:'),expires,path:'/'})}
export async function logout(){const c=await cookies();const t=c.get('photo_session')?.value;if(t)await db.session.deleteMany({where:{token:hash(t)}});c.delete('photo_session')}
