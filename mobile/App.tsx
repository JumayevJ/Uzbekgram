import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, View, useColorScheme} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync} from 'expo-audio';
import * as Notifications from 'expo-notifications';
import {io, Socket} from 'socket.io-client';
import {serverUrl} from './server-url';

type User = {id:string; username:string; firstName:string; lastName:string};
type Reaction = {userId:string; emoji:string};
type Message = {attachment?:{mime:string;size:number}|null;id:string; clientId:string; conversationId:string; senderId:string; content:string; createdAt:string; deletedAt:string|null; editedAt:string|null; reactions:Reaction[]; receipts:{userId:string;readAt:string|null;deliveredAt:string|null}[]};
type Conversation = {id:string;peer:User|null;lastMessage:Message|null;unreadCount:number};
type Session={server:string;token:string;user:User};
const SESSION_KEY='uzbekgram-session-v1';
const DEFAULT_SERVER=process.env.EXPO_PUBLIC_API_URL||'https://uzbekgram-beta.onrender.com';
const GOOGLE_RETURN='uzbekgram://google-auth';
const brandStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  icon: { width: 56, height: 56, borderRadius: 14 },
  name: { flexShrink: 1, fontWeight: '900', fontSize: 36, letterSpacing: -1.6 },
});
const name=(u:User|null)=>u ? [u.firstName,u.lastName].filter(Boolean).join(' ')||u.username : 'Suhbat';
const time=(date:string)=>new Date(date).toLocaleTimeString('uz-UZ',{hour:'2-digit',minute:'2-digit'});
const errorText=(e:unknown)=>e instanceof Error?e.message:'Xatolik yuz berdi';
async function request<T>(server:string,path:string,token?:string,body?:unknown):Promise<T>{
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 75_000);
  try {
    const result=await fetch(server+path,{signal:controller.signal,method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const json=await result.json().catch(()=>null);
    if(!result.ok || json===null) {
      const message = typeof json?.message === 'string' ? json.message : `Uzbekgram serveridan yaroqli javob kelmadi (${result.status}).`;
      throw Object.assign(new Error(message==='Beta invitation code required'?'Beta taklif kodini kiriting.':message),{status:result.status});
    }
    return json as T;
  } catch (error) {
    if (controller.signal.aborted || error instanceof TypeError) throw new Error('Serverga ulanib bo‘lmadi. Internetni tekshiring yoki birozdan keyin qayta urinib ko‘ring.');
    throw error;
  } finally { clearTimeout(timeout); }
}
const themes={
  dark:{bg:'#0b1721',panel:'#132633',field:'#1c3443',text:'#ecf6fa',muted:'#a0b8c6',line:'#2c4655',accent:'#40b9b0',mine:'#1c625e'},
  light:{bg:'#f1f6f5',panel:'#ffffff',field:'#e7efee',text:'#17343c',muted:'#547079',line:'#d4e2e0',accent:'#087d75',mine:'#c6ece4'},
};
export default function App(){
  return <SafeAreaProvider><Messenger/></SafeAreaProvider>;
}
function Messenger() {
  const preferred=useColorScheme();
  const [dark,setDark]=useState(preferred!=='light');
  const c=dark?themes.dark:themes.light;
  const [session,setSession]=useState<Session|null>(null);
  const [loading,setLoading]=useState(true);
  const [server,setServer]=useState(DEFAULT_SERVER);
  const [showServer,setShowServer]=useState(false);
  const [register,setRegister]=useState(false);
  const [inviteCode,setInviteCode]=useState('');
  const [identity,setIdentity]=useState('');
  const [password,setPassword]=useState('');
  const [firstName,setFirstName]=useState('');
  const [email,setEmail]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [connected,setConnected]=useState(false);
  const [conversations,setConversations]=useState<Conversation[]>([]);
  const [query,setQuery]=useState('');
  const [people,setPeople]=useState<User[]>([]);
  const [active,setActive]=useState<Conversation|null>(null);
  const [messages,setMessages]=useState<Message[]>([]);
  const [cursor,setCursor]=useState<string|null>(null);
  const [draft,setDraft]=useState('');
  const [typing,setTyping]=useState('');
  const recorder=useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording,setRecording]=useState(false);
  const socket=useRef<Socket|null>(null);
  const activeRef=useRef<Conversation|null>(null);
  const historyRequest=useRef(0);
  const listRequest=useRef(0);
  const queryRequest=useRef(0);
  const typingTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const list=useRef<FlatList<Message>>(null);
  const sessionRef=useRef<Session|null>(null);
  useEffect(()=>{
    SecureStore.getItemAsync(SESSION_KEY).then(async saved=>{
      if(!saved)return;
      const s:Session=JSON.parse(saved);
      setServer(s.server);
      try{
        const result=await request<{user:User}>(serverUrl(s.server,__DEV__),'/api/auth/me',s.token);
        setSession({...s,user:result.user});
      }catch(e){
        if((e as {status?:number}).status===401){await SecureStore.deleteItemAsync(SESSION_KEY);setServer(DEFAULT_SERVER);}
        setNotice(errorText(e));
      }
    }).catch(e=>setNotice(errorText(e))).finally(()=>setLoading(false));
  },[]);
  useEffect(()=>{sessionRef.current=session;},[session]);
  const auth=async(google=false)=>{
    if(busy)return;
    setBusy(true);setNotice('');
    try{
      const url=serverUrl(server||DEFAULT_SERVER,__DEV__);
      let data: {token:string;user:User};
      if (google) {
        const verifier = Array.from(await Crypto.getRandomBytesAsync(32), byte => byte.toString(16).padStart(2,'0')).join('');
        const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier);
        const start = await request<{url:string}>(url,'/api/auth/google/start',undefined,{channel:'mobile',intent:register?'register':'login',inviteCode,challenge});
        const browserUrl = new URL(start.url);
        if (browserUrl.origin !== url || browserUrl.pathname !== '/api/auth/google/open') throw new Error('Google kirish manzili tasdiqlanmadi.');
        const returned = await WebBrowser.openAuthSessionAsync(start.url,GOOGLE_RETURN);
        if (returned.type !== 'success') throw new Error('Google orqali kirish bekor qilindi.');
        const redirect = new URL(returned.url);
        if (redirect.protocol !== 'uzbekgram:' || redirect.hostname !== 'google-auth') throw new Error('Google javobi tasdiqlanmadi.');
        const ticket = redirect.searchParams.get('ticket');
        if (!ticket) {
          const status = redirect.searchParams.get('google');
          if (status==='existing') throw new Error('Eski hisobga parol bilan kiring va web profilda Google hisobini ulang.');
          if (status==='register') throw new Error('Bu Google hisobi bilan avval ro‘yxatdan o‘ting.');
          throw new Error('Google orqali kirish amalga oshmadi. Qayta urinib ko‘ring.');
        }
        data = await request(url,'/api/auth/google/mobile/exchange',undefined,{ticket,verifier});
      } else {
        data=await request(url,'/api/auth/mobile/'+(register?'register':'login'),undefined,register?{username:identity,email,firstName,password,inviteCode}:{identity,password});
      }
      if (!data?.token || !data.user) throw new Error('Server kirish uchun yaroqli javob qaytarmadi.');
      const s={server:url,token:data.token,user:data.user};
      await SecureStore.setItemAsync(SESSION_KEY,JSON.stringify(s));
      setPassword('');setInviteCode('');setSession(s);
    }catch(e){setNotice(errorText(e));}finally{setBusy(false);}
  };
  const refresh=useCallback(async(s:Session)=>{
    const id=++listRequest.current;
    try{const rows=await request<Conversation[]>(s.server,'/api/conversations',s.token);if(id===listRequest.current&&sessionRef.current===s)setConversations(rows);}
    catch(e){if(sessionRef.current===s)setNotice(errorText(e));}
  },[]);
  const read=useCallback((s:Session,rows:Message[])=>{
    for(const m of rows)if(m.senderId!==s.user.id&&!m.deletedAt&&!m.receipts.find(r=>r.userId===s.user.id)?.readAt)socket.current?.emit('message:read',{messageId:m.id});
  },[]);
  const history=useCallback(async(s:Session,id:string)=>{
    const version=++historyRequest.current;
    try{
      const result=await request<{messages:Message[];nextCursor:string|null}>(s.server,'/api/conversations/'+id+'/messages',s.token);
      if(version!==historyRequest.current||activeRef.current?.id!==id||sessionRef.current!==s)return;
      setMessages(old=>{const ids=new Set(result.messages.map(m=>m.id));const latest=result.messages.at(-1)?.createdAt??'';return [...result.messages,...old.filter(m=>m.conversationId===id&&!ids.has(m.id)&&m.createdAt>=latest)];});
      setCursor(result.nextCursor);read(s,result.messages);
    }catch(e){if(version===historyRequest.current)setNotice(errorText(e));}
  },[read]);
  useEffect(()=>{
    if(!session)return;
    const s=session;sessionRef.current=s;
    const ws=io(s.server+'/chat',{auth:{token:s.token},transports:['websocket'],reconnection:true});
    socket.current=ws;
    ws.on('connect',()=>{setConnected(true);void refresh(s);if(activeRef.current)void history(s,activeRef.current.id);});
    ws.on('disconnect',()=>setConnected(false));
    ws.on('connect_error',()=>setConnected(false));
    ws.on('conversation:update',()=>void refresh(s));
    ws.on('message:new',(m:Message)=>{
      if(activeRef.current?.id===m.conversationId){
        setMessages(old=>old.some(row=>row.id===m.id)?old:[...old,m]);
        read(s,[m]);
      }else if(m.senderId!==s.user.id)ws.emit('message:delivered',{messageId:m.id});
      void refresh(s);
    });
    ws.on('message:updated',(m:Message)=>setMessages(old=>old.map(row=>row.id===m.id?m:row)));
    ws.on('message:reaction',(event:{messageId:string;userId:string;emoji:string|null})=>setMessages(old=>old.map(m=>m.id===event.messageId&&!m.deletedAt?{...m,reactions:[...m.reactions.filter(r=>r.userId!==event.userId),...(event.emoji?[{userId:event.userId,emoji:event.emoji}]:[])]}:m)));
    ws.on('message:receipt',(event:{messageId:string;userId:string;kind:string})=>setMessages(old=>old.map(m=>m.id===event.messageId?{...m,receipts:m.receipts.map(r=>r.userId===event.userId?{...r,deliveredAt:r.deliveredAt||new Date().toISOString(),readAt:event.kind==='read'?new Date().toISOString():r.readAt}:r)}:m)));
    ws.on('typing:update',(e:{conversationId:string;typing:boolean})=>{if(activeRef.current?.id===e.conversationId){setTyping(e.typing?'yozmoqda…':'');if(typingTimer.current)clearTimeout(typingTimer.current);typingTimer.current=setTimeout(()=>setTyping(''),2500);}});
    void refresh(s);
    return ()=>{ws.disconnect();socket.current=null;if(typingTimer.current)clearTimeout(typingTimer.current);setConnected(false);};
  },[session,history,refresh,read]);
  useEffect(()=>{
    const id=++queryRequest.current;
    if(!session||query.trim().length<2){setPeople([]);return;}
    const timer=setTimeout(()=>request<User[]>(session.server,'/api/users/search?q='+encodeURIComponent(query.trim()),session.token).then(rows=>{if(id===queryRequest.current)setPeople(rows);}).catch(e=>setNotice(errorText(e))),300);
    return ()=>{clearTimeout(timer);queryRequest.current++;};
  },[session,query]);
  const open=(conv:Conversation)=>{
    if(!session)return;
    activeRef.current=conv;setActive(conv);setMessages([]);setDraft('');setCursor(null);setTyping('');setQuery('');void history(session,conv.id);
  };
  const start=async(person:User)=>{
    if(!session)return;
    try{const result=await request<{id:string}>(session.server,'/api/conversations/direct',session.token,{userId:person.id});open({id:result.id,peer:person,lastMessage:null,unreadCount:0});void refresh(session);}catch(e){setNotice(errorText(e));}
  };
  const send=async()=>{
    const ws=socket.current,conv=activeRef.current;
    if(!ws?.connected||!conv||!draft.trim()||busy)return;
    const content=draft.trim();setBusy(true);
    try{
      const result=await ws.timeout(10000).emitWithAck('message:send',{conversationId:conv.id,clientId:Crypto.randomUUID(),content});
      if(!result.ok)throw new Error(result.error??'Xabar yuborilmadi');
      if(activeRef.current?.id===conv.id)setDraft(current=>current.trim()===content?'':current);
    }catch(e){setNotice(errorText(e));}finally{setBusy(false);}
  };
  const upload=async(uri:string,mime:string,filename:string,conv:Conversation,s:Session)=>{
    const form=new FormData();
    form.append('clientId',Crypto.randomUUID());
    // React Native multipart file object, intentionally not a browser Blob.
    form.append('file',{uri,type:mime,name:filename} as unknown as Blob);
    const response=await fetch(s.server+'/api/conversations/'+conv.id+'/media',{method:'POST',headers:{Authorization:'Bearer '+s.token},body:form});
    if(!response.ok){const result=await response.json().catch(()=>null);throw new Error(result?.message??'Fayl yuborilmadi');}
    const message=await response.json() as Message;
    if(activeRef.current?.id===conv.id)setMessages(old=>old.some(m=>m.id===message.id)?old:[...old,message]);
  };
  const pickMedia=async()=>{
    if(!session||!active||busy||recording)return;
    const conv=active;setBusy(true);
    try{
      const result=await DocumentPicker.getDocumentAsync({type:['image/jpeg','image/png','video/mp4','audio/mp4','audio/mpeg','audio/ogg','audio/x-m4a'],copyToCacheDirectory:true});
      if(result.canceled)return;
      const file=result.assets[0];if(!file)throw new Error('Fayl tanlanmadi');
      if(file.size&&file.size>8*1024*1024)throw new Error('Fayl 8 MB dan kichik bo‘lishi kerak.');
      const type=file.mimeType==='audio/x-m4a'?'audio/mp4':file.mimeType;
      if(!type)throw new Error('Fayl formati noma’lum');
      await upload(file.uri,type,file.name,conv,session);
    }catch(e){setNotice(errorText(e));}finally{setBusy(false);}
  };
  const voice=async()=>{
    if(!session||!active||busy)return;
    setBusy(true);
    try{
      if(recording){
        await recorder.stop();setRecording(false);
        await setAudioModeAsync({allowsRecording:false});
        if(!recorder.uri)throw new Error('Ovoz yozilmadi');
        await upload(recorder.uri,'audio/mp4','voice.m4a',active,session);
        await FileSystem.deleteAsync(recorder.uri,{idempotent:true}).catch(()=>{});
      }else{
        const permission=await requestRecordingPermissionsAsync();
        if(!permission.granted)throw new Error('Mikrofon ruxsati kerak');
        await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true});
        await recorder.prepareToRecordAsync();recorder.record();setRecording(true);
      }
    }catch(e){setNotice(errorText(e));setRecording(false);}finally{setBusy(false);}
  };
  const download=async(m:Message)=>{
    if(!session||!m.attachment||busy)return;
    setBusy(true);
    let file:string|undefined;
    try{
      const ext=({'image/jpeg':'jpg','image/png':'png','video/mp4':'mp4','audio/mp4':'m4a','audio/mpeg':'mp3','audio/ogg':'ogg'} as Record<string,string>)[m.attachment.mime]||'bin';
      file=FileSystem.cacheDirectory+'uzbekgram-'+m.id+'.'+ext;
      const result=await FileSystem.downloadAsync(session.server+'/api/messages/'+m.id+'/media',file,{headers:{Authorization:'Bearer '+session.token}});
      if(result.status!==200)throw new Error('Faylni olish imkoni bo‘lmadi');
      if(!await Sharing.isAvailableAsync())throw new Error('Fayl ochish bu qurilmada mavjud emas');
      await Sharing.shareAsync(result.uri,{mimeType:m.attachment.mime});
    }catch(e){setNotice(errorText(e));}finally{if(file)await FileSystem.deleteAsync(file,{idempotent:true}).catch(()=>{});setBusy(false);}
  };
  const enablePush=async()=>{
    if(!session)return;
    try{
      const projectId=process.env.EXPO_PUBLIC_PROJECT_ID;
      if(!projectId)throw new Error('Push xizmati hali sozlanmagan.');
      if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('messages',{name:'Xabarlar',importance:Notifications.AndroidImportance.HIGH});
      const permission=await Notifications.requestPermissionsAsync();
      if(!permission.granted)throw new Error('Bildirishnomalar uchun ruxsat kerak');
      const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
      await request(session.server,'/api/push/register',session.token,{token});
      setNotice('Qurilma bildirishnomalar uchun ro‘yxatdan o‘tdi.');
    }catch(e){setNotice(errorText(e));}
  };
  const older=async()=>{
    if(!session||!active||!cursor||busy)return;
    const id=active.id;setBusy(true);
    try{const result=await request<{messages:Message[];nextCursor:string|null}>(session.server,'/api/conversations/'+id+'/messages?before='+encodeURIComponent(cursor),session.token);if(activeRef.current?.id!==id)return;setMessages(old=>[...result.messages.filter(m=>!old.some(o=>o.id===m.id)),...old]);setCursor(result.nextCursor);read(session,result.messages);}catch(e){setNotice(errorText(e));}finally{setBusy(false);}
  };
  const react=async(m:Message,emoji:string)=>{
    if(!session||!socket.current?.connected)return;
    try{const result=await socket.current.timeout(10000).emitWithAck('message:reaction',{messageId:m.id,emoji:m.reactions.some(r=>r.userId===session.user.id&&r.emoji===emoji)?null:emoji});if(!result.ok)throw new Error(result.error??'Reaksiya saqlanmadi');}catch(e){setNotice(errorText(e));}
  };
  const logout=async()=>{
    if(!session)return;
    try{await request(session.server,'/api/auth/logout',session.token,{});await SecureStore.deleteItemAsync(SESSION_KEY);activeRef.current=null;setActive(null);setMessages([]);setConversations([]);setSession(null);}
    catch(e){setNotice(errorText(e));}
  };
  const input=(placeholder:string,value:string,onChangeText:(s:string)=>void,secret=false)=><TextInput accessibilityLabel={placeholder} placeholder={placeholder} placeholderTextColor={c.muted} value={value} onChangeText={onChangeText} secureTextEntry={secret} autoCapitalize="none" style={[styles.input,{backgroundColor:c.field,color:c.text,borderColor:c.line}]}/>;
  const button=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.button,{backgroundColor:c.accent,opacity:disabled?.5:1}]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
  const header=(title:string,subtitle?:string)=><View style={[styles.header,{backgroundColor:c.panel,borderColor:c.line}]}>{active&&<Pressable disabled={recording||busy} onPress={()=>{activeRef.current=null;setActive(null);setMessages([]);}} accessibilityLabel="Orqaga"><Text style={[styles.back,{color:c.accent}]}>‹</Text></Pressable>}<View style={{flex:1}}><Text style={[styles.title,{color:c.text}]}>{title}</Text>{subtitle&&<Text style={{color:c.muted,fontSize:12}}>{subtitle}</Text>}</View><Switch accessibilityLabel="Qorong‘i mavzu" value={dark} onValueChange={setDark} trackColor={{true:c.accent}} /></View>;
  return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}><StatusBar barStyle={dark?'light-content':'dark-content'}/>
    {loading?<ActivityIndicator style={{flex:1}} color={c.accent}/>:!session?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.auth}>
      <View style={brandStyles.row}>
        <Image source={require('./assets/icon.png')} style={brandStyles.icon} accessible={false} />
        <Text style={[brandStyles.name,{color:c.text}]}>uzbekgram<Text style={{color:c.accent}}>.</Text></Text>
      </View>
      <Text style={[styles.title,{color:c.text}]}>{register?'Hisob yaratish':'Xush kelibsiz'}</Text>
      {register&&input('Beta taklif kodi (kerak bo‘lsa)',inviteCode,setInviteCode,true)}
      {button(register?'Google bilan ro‘yxatdan o‘tish':'Google orqali kirish',()=>void auth(true),busy)}
      {register&&input('Ism',firstName,setFirstName)}{register&&input('Elektron pochta',email,setEmail)}{input(register?'Username':'Username yoki email',identity,setIdentity)}{input('Parol',password,setPassword,true)}
      {button(busy?'Kuting…':register?'Ro‘yxatdan o‘tish':'Kirish',()=>void auth(),busy)}
      <Pressable accessibilityRole="button" accessibilityState={{expanded:showServer}} onPress={()=>setShowServer(!showServer)}><Text style={{color:c.accent,paddingVertical:8}}>Server sozlamalari</Text></Pressable>
      {showServer&&<>{input('HTTPS server manzili',server,setServer)}<Pressable accessibilityRole="button" onPress={()=>{setServer(DEFAULT_SERVER);setNotice('');}}><Text style={{color:c.accent,paddingVertical:8}}>Standart manzilni tiklash</Text></Pressable></>}
      <Pressable onPress={()=>{setRegister(v=>!v);setNotice('');}}><Text style={{color:c.accent,textAlign:'center',padding:10}}>{register?'Hisobingiz bormi? Kirish':'Yangi hisob yaratish'}</Text></Pressable>
    </ScrollView>:!active?<>{header('Uzbekgram',connected?'Ulangan':'Qayta ulanmoqda…')}
      <View style={styles.listSearch}>{input('Do‘stlarni qidiring',query,setQuery)}</View>
      {query.trim().length>=2?<FlatList data={people} keyExtractor={u=>u.id} renderItem={({item})=><Pressable style={[styles.row,{borderColor:c.line}]} onPress={()=>void start(item)}><View style={[styles.avatar,{backgroundColor:c.accent}]}><Text style={styles.buttonText}>{name(item).slice(0,1)}</Text></View><View style={{flex:1}}><Text style={[styles.name,{color:c.text}]}>{name(item)}</Text><Text style={{color:c.muted}}>@{item.username}</Text></View><Text style={{color:c.accent}}>›</Text></Pressable>}/>:<FlatList data={conversations} keyExtractor={v=>v.id} refreshing={false} onRefresh={()=>void refresh(session)} ListEmptyComponent={<Text style={[styles.empty,{color:c.muted}]}>Do‘stingizni qidirib, suhbat boshlang.</Text>} renderItem={({item})=><Pressable style={[styles.row,{borderColor:c.line}]} onPress={()=>open(item)}><View style={[styles.avatar,{backgroundColor:c.accent}]}><Text style={styles.buttonText}>{name(item.peer).slice(0,1)}</Text></View><View style={{flex:1}}><Text style={[styles.name,{color:c.text}]}>{name(item.peer)}</Text><Text numberOfLines={1} style={{color:c.muted}}>{item.lastMessage?.deletedAt?'Xabar o‘chirildi':item.lastMessage?.content||'Yangi suhbat'}</Text></View>{item.unreadCount>0&&<Text style={{color:c.accent,fontWeight:'700'}}>{item.unreadCount}</Text>}</Pressable>}/>}
      <View style={[styles.footer,{borderColor:c.line}]}><Text style={{color:c.text,flex:1}}>@{session.user.username}</Text><Pressable onPress={()=>void enablePush()} style={{marginRight:16}}><Text style={{color:c.accent}}>Bildirishnoma</Text></Pressable><Pressable onPress={()=>void logout()}><Text style={{color:c.accent}}>Chiqish</Text></Pressable></View>
    </>:<KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
      {header(name(active.peer),typing||(connected?'Ulangan':'Qayta ulanmoqda…'))}
      <FlatList ref={list} data={messages} keyExtractor={m=>m.id} contentContainerStyle={styles.chat} onContentSizeChange={()=>list.current?.scrollToEnd({animated:false})} ListHeaderComponent={cursor?<Pressable onPress={()=>void older()}><Text style={[styles.empty,{color:c.accent}]}>Oldingi xabarlarni yuklash</Text></Pressable>:null} renderItem={({item:m})=><View style={[styles.bubble,{backgroundColor:m.senderId===session.user.id?c.mine:c.panel,alignSelf:m.senderId===session.user.id?'flex-end':'flex-start'}]}><Text style={{color:c.text,fontSize:15}}>{m.deletedAt?'Xabar o‘chirildi':m.content}</Text><Text style={{color:c.muted,fontSize:10,textAlign:'right',marginTop:4}}>{time(m.createdAt)} {m.senderId===session.user.id&&m.receipts.some(r=>r.readAt)?'✓✓':''}</Text>{m.attachment&&!m.deletedAt&&<Pressable disabled={busy} onPress={()=>void download(m)}><Text style={{color:c.accent,paddingVertical:8}}>Faylni ochish · {Math.ceil(m.attachment.size/1024)} KB</Text></Pressable>}{!m.deletedAt&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:3}}>{['👍','❤️','😂','🔥'].map(emoji=><Pressable key={emoji} onPress={()=>void react(m,emoji)}><Text style={{color:c.text,fontSize:12}}>{emoji}{m.reactions.filter(r=>r.emoji===emoji).length||''}</Text></Pressable>)}</View>}</View>}/>
      <View style={[styles.composer,{backgroundColor:c.panel,borderColor:c.line}]}>{button("＋",()=>void pickMedia(),busy||recording)}{button(recording?"■":"🎙",()=>void voice(),busy)}<TextInput accessibilityLabel="Xabar matni" placeholder="Xabar yozing…" placeholderTextColor={c.muted} style={[styles.messageInput,{backgroundColor:c.field,color:c.text}]} multiline maxLength={4096} value={draft} onChangeText={value=>{setDraft(value);socket.current?.emit('typing:update',{conversationId:active.id,typing:!!value});}}/>{button('Yuborish',()=>void send(),busy||recording||!connected||!draft.trim())}</View>
    </KeyboardAvoidingView>}
    {!!notice&&<Pressable onPress={()=>setNotice('')} style={[styles.notice,{backgroundColor:c.panel,borderColor:c.line}]}><Text style={{color:c.text}}>{notice} ×</Text></Pressable>}
  </SafeAreaView>;
}
const styles=StyleSheet.create({auth:{flexGrow:1,padding:26,justifyContent:'center',gap:13},title:{fontSize:23,fontWeight:'700'},input:{borderWidth:1,borderRadius:12,padding:13,fontSize:15},button:{borderRadius:12,padding:13,alignItems:'center',justifyContent:'center'},buttonText:{color:'#fff',fontWeight:'700'},header:{paddingHorizontal:16,paddingVertical:13,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:12},back:{fontSize:36,lineHeight:39},listSearch:{padding:12},row:{padding:15,borderBottomWidth:StyleSheet.hairlineWidth,flexDirection:'row',alignItems:'center',gap:12},avatar:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center'},name:{fontWeight:'700',fontSize:16,marginBottom:4},empty:{textAlign:'center',padding:18,fontSize:13},footer:{flexDirection:'row',padding:18,borderTopWidth:1},chat:{padding:14,gap:8,flexGrow:1,justifyContent:'flex-end'},bubble:{padding:12,borderRadius:15,maxWidth:'85%',minWidth:100},composer:{flexDirection:'row',alignItems:'flex-end',gap:7,padding:10,borderTopWidth:1},messageInput:{flex:1,borderRadius:12,padding:12,maxHeight:125,minHeight:46},notice:{padding:13,borderWidth:1,borderRadius:12,margin:10}});
