import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, View, useColorScheme} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync} from 'expo-audio';
import * as Notifications from 'expo-notifications';
import {io, Socket} from 'socket.io-client';
import {serverUrl} from './server-url';
import EmailSignIn from './EmailSignIn';

type User = {id:string; username:string; firstName:string; lastName:string; bio?:string; email?:string};
type Reaction = {userId:string; emoji:string};
type Message = {attachment?:{mime:string;size:number}|null;replyTo?:{content:string;deletedAt:string|null}|null;id:string; clientId:string; conversationId:string; senderId:string; content:string; createdAt:string; deletedAt:string|null; editedAt:string|null; reactions:Reaction[]; receipts:{userId:string;readAt:string|null;deliveredAt:string|null}[]};
type Conversation = {id:string;peer:User|null;lastMessage:Message|null;unreadCount:number};
type Session={server:string;token:string;user:User};
const SESSION_KEY='uzbekgram-session-v1';
const DEFAULT_SERVER=process.env.EXPO_PUBLIC_API_URL||'https://uzbekgram-beta.onrender.com';
const reactions=['👍','❤️','😂','🔥','😮','😢'];
const name=(u:User|null)=>u ? [u.firstName,u.lastName].filter(Boolean).join(' ')||u.username : 'Suhbat';
const time=(date:string)=>new Date(date).toLocaleTimeString('uz-UZ',{hour:'2-digit',minute:'2-digit'});
const errorText=(e:unknown)=>e instanceof Error?e.message:'Xatolik yuz berdi';
async function request<T>(server:string,path:string,token?:string,body?:unknown,method=body===undefined?'GET':'POST'):Promise<T>{
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 75_000);
  try {
    const result=await fetch(server+path,{signal:controller.signal,method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const json=await result.json().catch(()=>null);
    if(!result.ok || json===null) {
      const message = typeof json?.message === 'string' ? json.message : `Uzbekgram serveridan yaroqli javob kelmadi (${result.status}).`;
      throw Object.assign(new Error(message),{status:result.status});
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
  const [replyTo,setReplyTo]=useState<Message|null>(null);
  const [editing,setEditing]=useState<Message|null>(null);
  const [selected,setSelected]=useState<Message|null>(null);
  const [chatSearch,setChatSearch]=useState(false);
  const [messageQuery,setMessageQuery]=useState('');
  const [matchingMessages,setMatchingMessages]=useState<Message[]>([]);
  const [searchingMessages,setSearchingMessages]=useState(false);
  const [profile,setProfile]=useState<{firstName:string;lastName:string;bio:string}|null>(null);
  const [refreshing,setRefreshing]=useState(false);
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
  const loadingOlder=useRef(false);
  const searchField=useRef<TextInput>(null);
  const composer=useRef<TextInput>(null);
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
  const verifyEmail=async(origin:string,attemptId:string,code:string)=>{
    const result=await request<{token:string;user:User}>(origin,'/api/auth/email/mobile/verify',undefined,{attemptId,code});
    if(!result?.token||!result.user)throw new Error('Server kirish uchun yaroqli javob qaytarmadi.');
    const next={server:origin,token:result.token,user:result.user};
    await SecureStore.setItemAsync(SESSION_KEY,JSON.stringify(next));
    setNotice('');setSession(next);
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
  useEffect(()=>{
    const term=messageQuery.trim();
    setMatchingMessages([]);
    if(!session||!active||!chatSearch||term.length<2){setSearchingMessages(false);return;}
    let current=true;
    setSearchingMessages(true);
    const timer=setTimeout(()=>{
      request<Message[]>(session.server,`/api/conversations/${active.id}/messages/search?q=${encodeURIComponent(term)}`,session.token)
        .then(result=>{if(current)setMatchingMessages(result);})
        .catch(error=>{if(current)setNotice(errorText(error));})
        .finally(()=>{if(current)setSearchingMessages(false);});
    },300);
    return()=>{current=false;clearTimeout(timer);};
  },[session,active,chatSearch,messageQuery,messages]);
  const open=(conv:Conversation)=>{
    if(!session)return;
    activeRef.current=conv;setActive(conv);setMessages([]);setDraft('');setReplyTo(null);setEditing(null);setCursor(null);setTyping('');setQuery('');setChatSearch(false);setMessageQuery('');void history(session,conv.id);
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
      const result=editing
        ? await ws.timeout(10000).emitWithAck('message:edit',{messageId:editing.id,content})
        : await ws.timeout(10000).emitWithAck('message:send',{conversationId:conv.id,clientId:Crypto.randomUUID(),content,replyToId:replyTo?.id});
      if(!result.ok)throw new Error(result.error??'Xabar yuborilmadi');
      if(activeRef.current?.id===conv.id){setDraft(current=>current.trim()===content?'':current);setReplyTo(null);setEditing(null);}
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
    const id=active.id;loadingOlder.current=true;setBusy(true);
    try{const result=await request<{messages:Message[];nextCursor:string|null}>(session.server,'/api/conversations/'+id+'/messages?before='+encodeURIComponent(cursor),session.token);if(activeRef.current?.id!==id)return;setMessages(old=>[...result.messages.filter(m=>!old.some(o=>o.id===m.id)),...old]);setCursor(result.nextCursor);read(session,result.messages);}catch(e){setNotice(errorText(e));}finally{setTimeout(()=>{loadingOlder.current=false;},250);setBusy(false);}
  };
  const react=async(m:Message,emoji:string)=>{
    if(!session||!socket.current?.connected)return;
    try{const result=await socket.current.timeout(10000).emitWithAck('message:reaction',{messageId:m.id,emoji:m.reactions.some(r=>r.userId===session.user.id&&r.emoji===emoji)?null:emoji});if(!result.ok)throw new Error(result.error??'Reaksiya saqlanmadi');}catch(e){setNotice(errorText(e));}
  };
  const logout=async()=>{
    if(!session)return;
    try{await request(session.server,'/api/auth/logout',session.token,{});await SecureStore.deleteItemAsync(SESSION_KEY);activeRef.current=null;setActive(null);setMessages([]);setConversations([]);setProfile(null);setSession(null);}
    catch(e){setNotice(errorText(e));}
  };
  const saveProfile=async()=>{
    if(!session||!profile||!profile.firstName.trim()||busy)return;
    setBusy(true);setNotice('');
    try {
      const result=await request<User>(session.server,'/api/users/me',session.token,profile,'PATCH');
      const next={...session,user:{...session.user,...result}};
      await SecureStore.setItemAsync(SESSION_KEY,JSON.stringify(next));
      setSession(next);setProfile(null);setNotice('Profil saqlandi.');
    }catch(error){setNotice(errorText(error));}finally{setBusy(false);}
  };
  const showProfile=()=>{
    if(session){setNotice('');setProfile({firstName:session.user.firstName,lastName:session.user.lastName,bio:session.user.bio??''});}
  };
  const remove=(message:Message)=>{
    setSelected(null);
    Alert.alert('Xabar o‘chirilsinmi?','Xabar ikkala foydalanuvchining suhbatidan o‘chiriladi.',[
      {text:'Bekor qilish',style:'cancel'},
      {text:'O‘chirish',style:'destructive',onPress:()=>void (async()=>{
        try{
          const ws=socket.current;
          if(!ws?.connected)throw new Error('Serverga ulanishni kuting.');
          const result=await ws.timeout(10000).emitWithAck('message:delete',{messageId:message.id});
          if(!result.ok)throw new Error(result.error??'Xabar o‘chirilmadi.');
        }catch(error){setNotice(errorText(error));}
      })()},
    ]);
  };
  const fieldStyle=[styles.input,{backgroundColor:c.field,color:c.text,borderColor:c.line}];
  const action=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.action,{opacity:disabled?.45:1}]}><Text style={[styles.actionText,{color:c.accent}]}>{label}</Text></Pressable>;
  const primary=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.primary,{opacity:disabled?.45:1}]}><Text style={styles.primaryText}>{label}</Text></Pressable>;
  const closeChat=()=>{if(!busy&&!recording){activeRef.current=null;setActive(null);setMessages([]);}};
  const personRow=(peer:User|null,detail:string,openRow:()=>void,badge?:number)=><Pressable accessibilityRole="button" onPress={openRow} style={[styles.row,{backgroundColor:c.panel,borderColor:c.line}]}>
    <View style={[styles.avatar,{backgroundColor:c.mine}]}><Text style={[styles.personName,{color:c.text}]}>{name(peer).slice(0,1).toUpperCase()}</Text></View>
    <View style={styles.flex}><Text style={[styles.personName,{color:c.text}]} numberOfLines={1}>{name(peer)}</Text><Text style={{color:c.muted}} numberOfLines={1}>{detail}</Text></View>
    {!!badge&&<Text style={[styles.badge,{color:c.text,backgroundColor:c.mine}]}>{badge}</Text>}
  </Pressable>;
  const preview=editing??replyTo;
  return <SafeAreaView style={[styles.flex,{backgroundColor:c.bg}]}>
    <StatusBar barStyle={dark?'light-content':'dark-content'}/>
    {loading?<ActivityIndicator style={styles.flex} color={c.accent}/>:!session?
      <EmailSignIn colors={c} server={server} defaultServer={DEFAULT_SERVER} onServerChange={setServer}
        start={(origin,email)=>request(origin,'/api/auth/email/mobile/start',undefined,{email})} verify={verifyEmail}/>:!active?<>
      <View style={[styles.header,{backgroundColor:c.panel,borderColor:c.line}]}>
        <Image source={require('./assets/icon.png')} style={styles.logo} accessible={false}/>
        <View style={styles.flex}><Text style={[styles.title,{color:c.text}]}>Suhbatlar</Text><Text style={{color:c.muted,fontSize:12}}>{connected?'Serverga ulangan':'Qayta ulanmoqda…'}</Text></View>
        {action('Profil',showProfile)}
      </View>
      <View style={styles.search}><TextInput ref={searchField} accessibilityLabel="Ism yoki username bo‘yicha qidirish" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} placeholder="Ism yoki username" placeholderTextColor={c.muted} style={fieldStyle}/></View>
      {query.trim().length>=2?<FlatList data={people} keyExtractor={u=>u.id} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={[styles.hint,{color:c.muted}]}>Mos foydalanuvchi topilmadi.</Text>}
        renderItem={({item})=>personRow(item,`@${item.username}`,()=>void start(item))}/>:<FlatList data={conversations} keyExtractor={item=>item.id}
        refreshing={refreshing} onRefresh={async()=>{setRefreshing(true);try{await refresh(session);}finally{setRefreshing(false);}}}
        ListEmptyComponent={<View style={styles.empty}><Image style={styles.emptyLogo} source={require('./assets/icon.png')} accessible={false}/><Text style={[styles.title,{color:c.text}]}>Suhbatlar yo‘q</Text><Text style={[styles.hint,{color:c.muted}]}>Do‘stingizni ism yoki username orqali toping.</Text>{primary('Suhbat boshlash',()=>searchField.current?.focus())}</View>}
        renderItem={({item})=>personRow(item.peer,item.lastMessage?.deletedAt?'Xabar o‘chirildi':item.lastMessage?.content||(item.lastMessage?.attachment?'Biriktirilgan fayl':'Yangi suhbat'),()=>open(item),item.unreadCount)}/>}
    </>:<KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':undefined}>
      <View style={[styles.header,{backgroundColor:c.panel,borderColor:c.line}]}>
        {action('Orqaga',closeChat,busy||recording)}
        <View style={styles.flex}><Text style={[styles.title,{color:c.text}]} numberOfLines={1}>{name(active.peer)}</Text><Text style={{color:c.muted,fontSize:12}}>{typing||(connected?'Ulangan':'Qayta ulanmoqda…')}</Text></View>
        {action(chatSearch?'Yopish':'Qidirish',()=>setChatSearch(value=>!value),recording)}
      </View>
      {chatSearch?<>
        <View style={styles.search}><TextInput accessibilityLabel="Suhbat ichidan qidirish" autoFocus value={messageQuery} onChangeText={setMessageQuery} maxLength={100} placeholder="Xabar ichidan qidirish" placeholderTextColor={c.muted} style={fieldStyle}/></View>
        <FlatList data={matchingMessages} keyExtractor={message=>message.id} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={searchingMessages?<ActivityIndicator color={c.accent}/>:<Text style={[styles.hint,{color:c.muted}]}>{messageQuery.trim().length<2?'Kamida 2 ta belgi kiriting.':'Mos xabar topilmadi.'}</Text>}
          renderItem={({item})=><View style={[styles.row,{backgroundColor:c.panel,borderColor:c.line}]}><View style={styles.flex}><Text style={{color:c.text,lineHeight:21}}>{item.content}</Text><Text style={{color:c.muted,fontSize:12}}>{new Date(item.createdAt).toLocaleDateString('uz-UZ')} · {time(item.createdAt)}</Text></View></View>}/>
      </>:<>
      <FlatList ref={list} data={messages} keyExtractor={m=>m.id} contentContainerStyle={styles.chat} maintainVisibleContentPosition={{minIndexForVisible:0}}
        onContentSizeChange={()=>{if(!loadingOlder.current)list.current?.scrollToEnd({animated:false});}}
        ListHeaderComponent={cursor?action('Oldingi xabarlarni yuklash',()=>void older(),busy):null}
        ListEmptyComponent={<Text style={[styles.hint,{color:c.muted}]}>Suhbatni birinchi xabar bilan boshlang.</Text>}
        renderItem={({item:m})=>{
          const mine=m.senderId===session.user.id;
          return <View style={[styles.bubble,{backgroundColor:mine?c.mine:c.panel,alignSelf:mine?'flex-end':'flex-start'}]}>
            {m.replyTo&&!m.deletedAt&&<Text style={[styles.quote,{color:c.muted,borderColor:c.accent}]} numberOfLines={2}>{m.replyTo.deletedAt?'O‘chirilgan xabar':m.replyTo.content||'Biriktirilgan fayl'}</Text>}
            {!!(m.content||m.deletedAt)&&<Text style={{color:m.deletedAt?c.muted:c.text,fontSize:15,lineHeight:21}}>{m.deletedAt?'Xabar o‘chirildi':m.content}</Text>}
            {m.attachment&&!m.deletedAt&&action(`Faylni ochish · ${Math.ceil(m.attachment.size/1024)} KB`,()=>void download(m),busy)}
            <View style={styles.meta}><Text style={{color:c.muted,fontSize:11}}>{time(m.createdAt)} {m.editedAt&&!m.deletedAt?'· tahrirlangan':''} {mine&&m.receipts.some(r=>r.readAt)?'✓✓':''}</Text>{!m.deletedAt&&action('Amallar',()=>setSelected(m))}</View>
            {!m.deletedAt&&!!m.reactions.length&&<View style={styles.actions}>{reactions.filter(emoji=>m.reactions.some(r=>r.emoji===emoji)).map(emoji=><React.Fragment key={emoji}>{action(`${emoji} ${m.reactions.filter(r=>r.emoji===emoji).length}`,()=>void react(m,emoji),!connected)}</React.Fragment>)}</View>}
          </View>;
        }}/>
      <View style={[styles.composeBox,{borderColor:c.line,backgroundColor:c.panel}]}>
        {preview&&<View style={[styles.context,{borderColor:c.accent}]}><View style={styles.flex}><Text style={{color:c.accent,fontWeight:'700'}}>{editing?'Tahrirlash':'Javob berish'}</Text><Text style={{color:c.muted}} numberOfLines={1}>{preview.content||'Fayl'}</Text></View>{action('Bekor qilish',()=>{if(editing)setDraft('');setReplyTo(null);setEditing(null);},busy)}</View>}
        <View style={styles.compose}><TextInput ref={composer} accessibilityLabel="Xabar matni" placeholder="Xabar yozing…" placeholderTextColor={c.muted} value={draft} multiline maxLength={4096}
          onChangeText={value=>{setDraft(value);socket.current?.volatile.emit('typing:update',{conversationId:active.id,typing:!!value});}} style={[fieldStyle,styles.messageInput]}/>
          {primary(editing?'Saqlash':'Yuborish',()=>void send(),busy||recording||!connected||!draft.trim())}
        </View>
        {!editing&&<View style={styles.actions}>{action('Fayl biriktirish',()=>void pickMedia(),busy||recording)}{action(recording?'Ovozni yuborish':'Ovoz yozish',()=>void voice(),busy)}</View>}
      </View>
      </>}
    </KeyboardAvoidingView>}
    {session&&profile&&<Modal transparent animationType="slide" onRequestClose={()=>setProfile(null)}><View style={styles.overlay}>
      <View style={[styles.sheet,{backgroundColor:c.panel}]}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
        <View style={styles.meta}><Text style={[styles.title,{color:c.text}]}>Mening profilim</Text>{action('Yopish',()=>setProfile(null),busy)}</View>
        <Text style={{color:c.muted}}>@{session.user.username}{session.user.email?` · ${session.user.email}`:''}</Text>
        <TextInput accessibilityLabel="Ism" placeholder="Ism" placeholderTextColor={c.muted} value={profile.firstName} maxLength={60} onChangeText={firstName=>setProfile({...profile,firstName})} style={fieldStyle}/>
        <TextInput accessibilityLabel="Familiya" placeholder="Familiya" placeholderTextColor={c.muted} value={profile.lastName} maxLength={60} onChangeText={lastName=>setProfile({...profile,lastName})} style={fieldStyle}/>
        <TextInput accessibilityLabel="O‘zim haqimda" placeholder="O‘zim haqimda" placeholderTextColor={c.muted} value={profile.bio} maxLength={240} onChangeText={bio=>setProfile({...profile,bio})} style={fieldStyle}/>
        {!!notice&&<Text accessibilityRole="alert" style={{color:c.text}}>{notice}</Text>}
        {primary('Profilni saqlash',()=>void saveProfile(),busy||!profile.firstName.trim())}
        <View style={styles.meta}><Text style={{color:c.text}}>Qorong‘i mavzu</Text><Switch accessibilityLabel="Qorong‘i mavzu" value={dark} onValueChange={setDark}/></View>
        {action('Bildirishnomalar',()=>{setProfile(null);void enablePush();},busy)}{action('Hisobdan chiqish',()=>void logout(),busy)}
      </ScrollView></View>
    </View></Modal>}
    {session&&selected&&<Modal transparent animationType="slide" onRequestClose={()=>setSelected(null)}><View style={styles.overlay}><View style={[styles.sheet,styles.sheetContent,{backgroundColor:c.panel}]}>
      <View style={styles.meta}><Text style={[styles.title,{color:c.text}]}>Xabar amallari</Text>{action('Yopish',()=>setSelected(null))}</View>
      <View style={styles.actions}>{reactions.map(emoji=><React.Fragment key={emoji}>{action(emoji,()=>{void react(selected,emoji);setSelected(null);},!connected)}</React.Fragment>)}</View>
      {action('Javob berish',()=>{if(editing)setDraft('');setEditing(null);setReplyTo(selected);setSelected(null);})}
      {selected.senderId===session.user.id&&<>{!selected.attachment&&action('Tahrirlash',()=>{setReplyTo(null);setEditing(selected);setDraft(selected.content);setSelected(null);},!connected)}{action('O‘chirish',()=>remove(selected),!connected)}</>}
    </View></View></Modal>}
    {!!notice&&!profile&&<Pressable accessibilityRole="alert" onPress={()=>setNotice('')} style={[styles.notice,{backgroundColor:c.panel,borderColor:c.line}]}><Text style={{color:c.text}}>{notice} ×</Text></Pressable>}
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  flex:{flex:1}, header:{paddingHorizontal:16,paddingVertical:12,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:12},
  title:{fontSize:22,fontWeight:'800',letterSpacing:-.4},logo:{width:40,height:40,borderRadius:11},emptyLogo:{width:62,height:62,borderRadius:17},
  search:{padding:14},input:{minHeight:48,borderWidth:1,borderRadius:12,paddingHorizontal:13,fontSize:16},
  row:{flexDirection:'row',alignItems:'center',gap:12,padding:13,marginBottom:7,marginHorizontal:14,borderRadius:15,borderWidth:1},
  avatar:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'},personName:{fontSize:16,fontWeight:'700',marginBottom:3},
  badge:{paddingVertical:4,paddingHorizontal:9,borderRadius:12,fontWeight:'700'},empty:{alignItems:'center',padding:28,gap:13},hint:{textAlign:'center',fontSize:14,lineHeight:21},
  action:{minHeight:42,justifyContent:'center',paddingHorizontal:6},actionText:{fontWeight:'700',fontSize:14},primary:{borderRadius:12,minHeight:46,paddingHorizontal:14,alignItems:'center',justifyContent:'center',backgroundColor:'#08675e'},primaryText:{color:'#fff',fontWeight:'800'},
  chat:{padding:14,gap:9,flexGrow:1,justifyContent:'flex-end'},bubble:{paddingHorizontal:12,paddingTop:10,borderRadius:16,maxWidth:'88%',minWidth:126},quote:{borderLeftWidth:2,paddingLeft:8,marginBottom:7,fontSize:13},
  meta:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},actions:{flexDirection:'row',flexWrap:'wrap',gap:8},
  composeBox:{borderTopWidth:1,paddingHorizontal:12,paddingTop:10},compose:{flexDirection:'row',gap:8,alignItems:'flex-end'},messageInput:{flex:1,maxHeight:120,paddingVertical:9},context:{borderLeftWidth:3,paddingLeft:8,marginBottom:8,flexDirection:'row',alignItems:'center'},
  overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#020f16a0'},sheet:{borderTopLeftRadius:23,borderTopRightRadius:23,maxHeight:'85%'},sheetContent:{padding:20,gap:10},notice:{padding:13,borderWidth:1,borderRadius:12,margin:10},
});
