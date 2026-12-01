import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase,isOperatorMode} from '../infrastructure/supabase/client';

export function usePosDisplaySettings(enabled=true,operatorOnly=false){
 const[settings,setSettings]=useState<Record<string,unknown>|null>(null);
 const generation=useRef(0);
 const invalidate=useCallback(()=>{generation.current++;},[]);
 const load=useCallback(async()=>{
  const request=++generation.current;
  if(!enabled||(operatorOnly&&!isOperatorMode())){setSettings(null);return;}
  const{data}=await supabase.rpc('get_pos_display_settings');
  if(!data||request!==generation.current)return;
  const row=data as Record<string,unknown>;
  const path=String(row.logoPath||'');
  setSettings({...row,logoUrl:path?supabase.storage.from('restaurant-assets').getPublicUrl(path).data.publicUrl:''});
 },[enabled,operatorOnly]);
 useEffect(()=>{let active=true;const refresh=()=>{if(active)void load();};refresh();window.addEventListener('pos-settings-updated',refresh);return()=>{active=false;invalidate();window.removeEventListener('pos-settings-updated',refresh);};},[load,invalidate]);
 return settings;
}
