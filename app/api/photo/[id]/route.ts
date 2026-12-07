import {db} from '../../../../lib/db';
import {user} from '../../../../lib/auth';
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params;const p=await db.photo.findUnique({where:{id},include:{profile:true}});if(!p||(!p.profile.published&&(await user())?.id!==p.profile.userId))return new Response(null,{status:404});return new Response(new Uint8Array(p.bytes),{headers:{'Content-Type':p.mime,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}})}
