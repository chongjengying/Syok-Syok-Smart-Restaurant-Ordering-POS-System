import {supabase} from '../infrastructure/supabase/client';
export async function fetchSystemSettings(){
 const [settings,platform]=await Promise.all([supabase.rpc('get_system_administration'),supabase.rpc('is_platform_administrator')]);
 if(settings.error||platform.error)return{data:null,error:settings.error||platform.error};
 return{data:settings.data?{...settings.data,canEdit:Boolean(settings.data.canEdit)&&platform.data===true}:null,error:null};
}
export const persistSystemSettings=(payload:Record<string,unknown>,revision:number)=>supabase.rpc('save_system_administration',{p_payload:payload,p_expected_revision:revision});
export async function uploadRestaurantLogo(file:File){const extension=file.type==='image/jpeg'?'jpg':file.type.split('/')[1];const path=`branding/logo-${crypto.randomUUID()}.${extension}`;const result=await supabase.storage.from('restaurant-assets').upload(path,file,{upsert:false,contentType:file.type});if(result.error)return{data:null,error:result.error};return{data:{path,url:supabase.storage.from('restaurant-assets').getPublicUrl(path).data.publicUrl},error:null};}
export const getRestaurantLogoUrl=(path:string)=>path?supabase.storage.from('restaurant-assets').getPublicUrl(path).data.publicUrl:'';
