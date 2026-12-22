import {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, BackHandler, FlatList, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, View, useColorScheme, useWindowDimensions} from 'react-native';
import {SafeAreaProvider, SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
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
import {Avatar, Button, Icon, themes, type IconName} from './ui';

type User = {id:string; username:string; firstName:string; lastName:string; bio?:string; email?:string};
type Reaction = {userId:string; emoji:string};
type Message = {attachment?:{mime:string;size:number}|null;replyTo?:{content:string;deletedAt:string|null}|null;id:string; clientId:string; conversationId:string; senderId:string; content:string; createdAt:string; deletedAt:string|null; editedAt:string|null; reactions:Reaction[]; receipts:{userId:string;readAt:string|null;deliveredAt:string|null}[]};
type Conversation = {id:string;peer:User|null;lastMessage:Message|null;unreadCount:number};
type Session={server:string;token:string;user:User};
const SESSION_KEY='uzbekgram-session-v1';
const THEME_KEY='uzbekgram-theme-v1';
const DEFAULT_SERVER=process.env.EXPO_PUBLIC_API_URL||'https://uzbekgram-beta.onrender.com';
const reactions=['👍','❤️','😂','🔥','😮','😢'];
const name=(u:User|null)=>u ? [u.firstName,u.lastName].filter(Boolean).join(' ')||u.username : 'Suhbat';
const time=(date:string)=>new Date(date).toLocaleTimeString('uz-UZ',{hour:'2-digit',minute:'2-digit'});
const months=['yanvar','fevral','mart','aprel','may','iyun','iyul','avgust','sentabr','oktabr','noyabr','dekabr'];
const day=(date:string)=>{
  const value=new Date(date);
  return value.getDate()+'-'+months[value.getMonth()]+' '+value.getFullYear();
};
const messageText=(message:Message|null)=>message?.deletedAt?'Xabar o‘chirildi':message?.content||(message?.attachment?'Biriktirilgan fayl':'Yangi suhbat');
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
export default function App(){
  return <SafeAreaProvider><Messenger/></SafeAreaProvider>;
}
function Messenger() {
  const insets=useSafeAreaInsets();
  const preferred=useColorScheme();
  const {width,fontScale}=useWindowDimensions();
  const [themePreference,setThemePreference]=useState<'dark'|'light'|null>(null);
  const dark=(themePreference??preferred)!=='light';
  const c=dark?themes.dark:themes.light;
  const [session,setSession]=useState<Session|null>(null);
  const [loading,setLoading]=useState(true);
  const [server,setServer]=useState(DEFAULT_SERVER);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [connected,setConnected]=useState(false);
  const [conversations,setConversations]=useState<Conversation[]>([]);
  const [inboxLoading,setInboxLoading]=useState(true);
  const [unreadOnly,setUnreadOnly]=useState(false);
  const [query,setQuery]=useState('');
  const [searchFocused,setSearchFocused]=useState(false);
  const [people,setPeople]=useState<User[]>([]);
  const [peopleQuery,setPeopleQuery]=useState('');
  const [searchingPeople,setSearchingPeople]=useState(false);
  const [active,setActive]=useState<Conversation|null>(null);
  const [messages,setMessages]=useState<Message[]>([]);
  const [historyLoading,setHistoryLoading]=useState(false);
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
  const nearBottom=useRef(true);
  const searchField=useRef<TextInput>(null);
  const composer=useRef<TextInput>(null);
  const sessionRef=useRef<Session|null>(null);
  useEffect(()=>{
    SecureStore.getItemAsync(THEME_KEY).then(saved=>{
      if(saved==='dark'||saved==='light')setThemePreference(saved);
    }).catch(()=>{});
  },[]);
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
    finally{if(id===listRequest.current&&sessionRef.current===s)setInboxLoading(false);}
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
    finally{if(version===historyRequest.current&&activeRef.current?.id===id)setHistoryLoading(false);}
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
    const term=query.trim();
    if(!session||term.length<2){setPeople([]);setPeopleQuery('');setSearchingPeople(false);return;}
    setSearchingPeople(true);
    const timer=setTimeout(()=>{
      request<User[]>(session.server,'/api/users/search?q='+encodeURIComponent(term),session.token)
        .then(rows=>{if(id===queryRequest.current){setPeople(rows);setPeopleQuery(term);}})
        .catch(e=>{if(id===queryRequest.current)setNotice(errorText(e));})
        .finally(()=>{if(id===queryRequest.current)setSearchingPeople(false);});
    },300);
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
    Keyboard.dismiss();nearBottom.current=true;setHistoryLoading(true);
    activeRef.current=conv;setActive(conv);setMessages([]);setDraft('');setReplyTo(null);setEditing(null);setCursor(null);setTyping('');setQuery('');setSearchFocused(false);setChatSearch(false);setMessageQuery('');void history(session,conv.id);
  };
  const start=async(person:User)=>{
    if(!session)return;
    try{const result=await request<{id:string}>(session.server,'/api/conversations/direct',session.token,{userId:person.id});open({id:result.id,peer:person,lastMessage:null,unreadCount:0});void refresh(session);}catch(e){setNotice(errorText(e));}
  };
  const send=async()=>{
    const ws=socket.current,conv=activeRef.current;
    if(!ws?.connected||!conv||!draft.trim()||busy)return;
    const content=draft.trim();setBusy(true);
    if(!editing)nearBottom.current=true;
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
    if(!session||busy)return;
    setBusy(true);
    try{
      await request(session.server,'/api/auth/logout',session.token,{});await SecureStore.deleteItemAsync(SESSION_KEY);
      activeRef.current=null;setActive(null);setMessages([]);setConversations([]);setProfile(null);setSession(null);
      setInboxLoading(true);setUnreadOnly(false);setQuery('');setSearchFocused(false);
    }
    catch(e){setNotice(errorText(e));}
    finally{setBusy(false);}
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
  const closeChat=useCallback(()=>{
    if(busy||recording)return;
    Keyboard.dismiss();
    activeRef.current=null;setActive(null);setMessages([]);setSelected(null);
  },[busy,recording]);

  function toggleChatSearch(){
    if(chatSearch){Keyboard.dismiss();setMessageQuery('');}
    setChatSearch(value=>!value);
  }

  useEffect(()=>{
    if(!active)return;
    const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(chatSearch){setChatSearch(false);setMessageQuery('');}
      else closeChat();
      return true;
    });
    return()=>subscription.remove();
  },[active,chatSearch,closeChat]);

  function leavePeopleSearch(){
    setQuery('');setSearchFocused(false);searchField.current?.blur();Keyboard.dismiss();
  }

  function changeTheme(enabled:boolean){
    const preference=enabled?'dark':'light';
    setThemePreference(preference);
    void SecureStore.setItemAsync(THEME_KEY,preference).catch(()=>{});
  }

  const preview=editing??replyTo;
  const term=query.trim();
  const findingPeople=searchFocused||!!term;
  const unread=conversations.filter(item=>item.unreadCount>0);
  const visibleConversations=unreadOnly?unread:conversations;
  const profileFields=[
    {key:'firstName',label:'Ism',limit:60},
    {key:'lastName',label:'Familiya',limit:60},
    {key:'bio',label:'O‘zim haqimda',limit:240},
  ] as const;
  const fieldStyle=[styles.input,{backgroundColor:c.field,color:c.text,borderColor:c.line}];

  function status(label:string,positive:boolean){
    return <View style={styles.status}>
      <View style={[styles.dot,{backgroundColor:positive?c.accent:c.amber}]} />
      <Text style={[styles.statusText,{color:c.muted}]}>{label}</Text>
    </View>;
  }

  function emptyState(icon:IconName,title:string,detail:string){
    return <View style={styles.empty}>
      <View style={[styles.emptyIcon,{backgroundColor:c.mine}]}><Icon name={icon} color={c.accent} size={27}/></View>
      <Text style={[styles.emptyTitle,{color:c.text}]}>{title}</Text>
      <Text style={[styles.hint,{color:c.muted}]}>{detail}</Text>
    </View>;
  }

  function personRow(peer:User|null,detail:string,onPress:()=>void,conversation?:Conversation){
    const count=conversation?.unreadCount??0;
    return <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name(peer),detail,count>0?count+' ta o‘qilmagan xabar':''].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({pressed})=>[styles.row,{backgroundColor:pressed||count>0?c.mine:c.panel,borderColor:c.line}]}
    >
      <Avatar name={name(peer)} theme={c}/>
      <View style={styles.rowMain}>
        <Text style={[styles.personName,{color:c.text}]} numberOfLines={1}>{name(peer)}</Text>
        <Text style={[styles.rowDetail,{color:c.muted}]} numberOfLines={1}>{detail}</Text>
      </View>
      <View style={styles.rowAside}>
        {conversation?.lastMessage&&<Text style={[styles.timestamp,{color:c.muted}]}>{time(conversation.lastMessage.createdAt)}</Text>}
        {count>0?<Text style={[styles.badge,{color:c.onPrimary,backgroundColor:c.primary}]}>{count>99?'99+':count}</Text>:!conversation&&<Icon name="arrow-up-right" color={c.muted} size={18}/>}
      </View>
    </Pressable>;
  }

  function navItem(icon:IconName,label:string,selected:boolean,onPress:()=>void){
    return <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected}} onPress={onPress}
      style={({pressed})=>[styles.navItem,{backgroundColor:selected||pressed?c.mine:'transparent'}]}>
      <Icon name={icon} color={selected?c.accent:c.muted}/>
      <Text style={[styles.navLabel,{color:selected?c.accent:c.muted}]}>{label}</Text>
    </Pressable>;
  }

  return <SafeAreaView style={[styles.flex,{backgroundColor:c.bg}]}>
    <StatusBar barStyle={dark?'light-content':'dark-content'}/>
    <View style={styles.frame}>
      {loading?<ActivityIndicator accessibilityLabel="Hisob yuklanmoqda" style={styles.flex} color={c.accent}/>:!session?
        <EmailSignIn colors={c} server={server} defaultServer={DEFAULT_SERVER} onServerChange={setServer}
          start={(origin,email)=>request(origin,'/api/auth/email/mobile/start',undefined,{email})} verify={verifyEmail}/>:!active?<>
        <View style={styles.inboxHeader}>
          <View style={styles.inboxTitleRow}>
            <Image source={require('./assets/icon.png')} style={styles.logo} accessible={false}/>
            <View style={styles.rowMain}>
              <Text accessibilityRole="header" style={[styles.inboxTitle,{color:c.text}]}>{findingPeople?'Qidiruv':'Suhbatlar'}</Text>
              {status(connected?'Ulangan':'Ulanmoqda…',connected)}
            </View>
            {findingPeople
              ? <Button theme={c} label="Qidiruvni yopish" icon="x" iconOnly variant="tonal" onPress={leavePeopleSearch}/>
              : <Button theme={c} label="Yangi suhbat" icon="edit" iconOnly={width<360||fontScale>1.15} variant="primary" onPress={()=>searchField.current?.focus()}/>}
          </View>
          <View style={[styles.searchField,{backgroundColor:c.panel,borderColor:searchFocused?c.accent:c.line}]}>
            <Icon name="search" color={c.muted}/>
            <TextInput ref={searchField} accessibilityLabel="Ism yoki username bo‘yicha qidirish" value={query} onChangeText={setQuery}
              onFocus={()=>setSearchFocused(true)} onBlur={()=>setSearchFocused(false)} autoCapitalize="none" autoCorrect={false}
              maxLength={80} returnKeyType="search" placeholder="Ism yoki username" placeholderTextColor={c.muted}
              style={[styles.searchInput,{color:c.text}]}/>
            {!!query&&<Button theme={c} label="Qidiruv matnini tozalash" icon="x" iconOnly onPress={()=>{setQuery('');searchField.current?.focus();}}/>}
          </View>
          {!findingPeople&&<View style={styles.filters}>
            {[{label:'Barchasi',only:false},{label:unread.length?'O‘qilmagan · '+unread.length:'O‘qilmagan',only:true}].map(({label,only})=>
              <Pressable key={String(only)} accessibilityRole="button" accessibilityState={{selected:unreadOnly===only}}
                onPress={()=>setUnreadOnly(only)} style={({pressed})=>[styles.filter,{
                  backgroundColor:unreadOnly===only||pressed?c.mine:c.panel,borderColor:unreadOnly===only?c.accent:c.line,
                }]}>
                <Text style={[styles.filterLabel,{color:unreadOnly===only?c.accent:c.muted}]}>{label}</Text>
              </Pressable>)}
          </View>}
        </View>

        {findingPeople?<FlatList key="people" data={peopleQuery===term?people:[]} keyExtractor={u=>u.id}
          contentContainerStyle={styles.inboxList} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          ListEmptyComponent={term.length<2?emptyState('search','Odamlarni toping','Ism yoki username’dan kamida 2 ta belgi kiriting.')
            :searchingPeople?<ActivityIndicator accessibilityLabel="Qidirilmoqda" style={styles.loader} color={c.accent}/>
            :emptyState('user','Natija topilmadi','Boshqa ism yoki username yozib ko‘ring.')}
          renderItem={({item})=>personRow(item,'@'+item.username,()=>void start(item))}/>
          :<FlatList key="conversations" data={visibleConversations} keyExtractor={item=>item.id}
            contentContainerStyle={styles.inboxList} keyboardShouldPersistTaps="handled"
            refreshing={refreshing} onRefresh={async()=>{setRefreshing(true);try{await refresh(session);}finally{setRefreshing(false);}}}
            ListEmptyComponent={inboxLoading?<ActivityIndicator accessibilityLabel="Suhbatlar yuklanmoqda" style={styles.loader} color={c.accent}/>
              :unreadOnly?emptyState('check-circle','Hamma xabar o‘qilgan','Yangi xabarlar shu yerda ko‘rinadi.')
              :emptyState('message-circle','Suhbatlar hali yo‘q','Yangi suhbat ochish uchun do‘stingizni qidiring.')}
            renderItem={({item})=>personRow(item.peer,messageText(item.lastMessage),()=>open(item),item)}/>}

        {!searchFocused&&<View accessibilityRole="tablist" style={[styles.nav,{backgroundColor:c.panel,borderColor:c.line}]}>
          {navItem('message-circle','Suhbatlar',!findingPeople&&!profile,leavePeopleSearch)}
          {navItem('search','Qidiruv',findingPeople&&!profile,()=>searchField.current?.focus())}
          {navItem('user','Profil',!!profile,()=>{Keyboard.dismiss();showProfile();})}
        </View>}
      </>:<KeyboardAvoidingView style={styles.flex} behavior={Platform.OS==='ios'?'padding':'height'} keyboardVerticalOffset={insets.top}>
        <View style={[styles.chatHeader,{backgroundColor:c.panel,borderColor:c.line}]}>
          <Button theme={c} label="Suhbatlarga qaytish" icon="arrow-left" iconOnly onPress={closeChat} disabled={busy||recording}/>
          <Avatar name={name(active.peer)} theme={c} size={40}/>
          <View style={styles.rowMain}>
            <Text accessibilityRole="header" style={[styles.chatTitle,{color:c.text}]} numberOfLines={1}>{name(active.peer)}</Text>
            {status(typing||(connected?'Ulangan':'Ulanmoqda…'),connected)}
          </View>
          <Button theme={c} label={chatSearch?'Qidiruvni yopish':'Suhbat ichidan qidirish'} icon={chatSearch?'x':'search'}
            iconOnly variant="tonal" onPress={toggleChatSearch} disabled={recording}/>
        </View>

        {chatSearch?<>
          <View style={[styles.searchField,styles.chatSearchField,{backgroundColor:c.panel,borderColor:c.line}]}>
            <Icon name="search" color={c.muted}/>
            <TextInput accessibilityLabel="Xabar matnini qidirish" autoFocus value={messageQuery} onChangeText={setMessageQuery}
              maxLength={100} placeholder="Xabar ichidan qidirish" placeholderTextColor={c.muted} style={[styles.searchInput,{color:c.text}]}/>
          </View>
          <FlatList data={matchingMessages} keyExtractor={message=>message.id} keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.inboxList}
            ListEmptyComponent={searchingMessages?<ActivityIndicator style={styles.loader} color={c.accent}/>
              :messageQuery.trim().length<2?emptyState('search','Xabarlarni qidiring','Kamida 2 ta belgi kiriting.')
              :emptyState('message-square','Xabar topilmadi','Boshqa so‘z bilan qidirib ko‘ring.')}
            renderItem={({item})=><View style={[styles.row,{backgroundColor:c.panel,borderColor:c.line}]}>
              <View style={styles.rowMain}>
                <Text style={[styles.messageText,{color:c.text}]}>{item.content}</Text>
                <Text style={[styles.timestamp,{color:c.muted}]}>{day(item.createdAt)} · {time(item.createdAt)}</Text>
              </View>
            </View>}/>
        </>:<>
          <FlatList ref={list} data={messages} keyExtractor={m=>m.id} contentContainerStyle={styles.chat}
            maintainVisibleContentPosition={{minIndexForVisible:0}} keyboardShouldPersistTaps="handled"
            onScroll={({nativeEvent:{layoutMeasurement,contentOffset,contentSize}})=>{
              nearBottom.current=contentSize.height-layoutMeasurement.height-contentOffset.y<112;
            }}
            scrollEventThrottle={64}
            onContentSizeChange={()=>{if(!loadingOlder.current&&nearBottom.current)list.current?.scrollToEnd({animated:false});}}
            ListHeaderComponent={cursor?<Button theme={c} label="Oldingi xabarlar" icon="chevrons-up" variant="tonal"
              style={styles.older} onPress={()=>void older()} disabled={busy}/>:null}
            ListEmptyComponent={historyLoading?<ActivityIndicator style={styles.loader} color={c.accent}/>
              :emptyState('message-circle','Suhbatni boshlang','Birinchi xabarni yuboring.')}
            renderItem={({item:m,index})=>{
              const mine=m.senderId===session.user.id;
              const dateLabel=day(m.createdAt);
              const previous=messages[index-1];
              const newDay=!previous||dateLabel!==day(previous.createdAt);
              const readReceipt=mine&&m.receipts.some(r=>r.readAt);
              const delivered=mine&&m.receipts.some(r=>r.deliveredAt);
              return <View style={styles.messageRow}>
                {newDay&&<Text style={[styles.day,{color:c.muted,backgroundColor:c.field}]}>{dateLabel}</Text>}
                <View style={[styles.bubble,mine?styles.mine:styles.theirs,{backgroundColor:mine?c.mine:c.panel,borderColor:mine?c.mine:c.line}]}>
                  <Pressable disabled={!!m.deletedAt} accessibilityRole={m.deletedAt?'text':'button'}
                    accessibilityLabel={[m.deletedAt?'':'Xabar amallari',messageText(m),time(m.createdAt),
                      readReceipt?'O‘qilgan':delivered?'Yetkazilgan':''].filter(Boolean).join(', ')}
                    accessibilityHint={m.deletedAt?undefined:'Javob berish va boshqa amallarni ochadi'}
                    onPress={()=>setSelected(m)} style={({pressed})=>[styles.messageBody,{opacity:pressed?.72:1}]}>
                    {m.replyTo&&!m.deletedAt&&<Text style={[styles.quote,{color:c.muted,borderColor:c.accent}]} numberOfLines={2}>
                      {m.replyTo.deletedAt?'O‘chirilgan xabar':m.replyTo.content||'Biriktirilgan fayl'}</Text>}
                    <Text style={[styles.messageText,{color:m.deletedAt?c.muted:c.text}]}>{messageText(m)}</Text>
                    <View style={styles.messageMeta}>
                      <Text style={[styles.timestamp,{color:c.muted}]}>{time(m.createdAt)}{m.editedAt&&!m.deletedAt?' · tahrirlangan':''}</Text>
                      {mine&&!m.deletedAt&&<Text style={[styles.timestamp,{color:readReceipt?c.accent:c.muted}]}>{readReceipt||delivered?'✓✓':'✓'}</Text>}
                      {!m.deletedAt&&<Icon name="more-horizontal" size={15} color={c.muted}/>}
                    </View>
                  </Pressable>
                  {m.attachment&&!m.deletedAt&&<Button theme={c} label={'Faylni ochish · '+Math.ceil(m.attachment.size/1024)+' KB'}
                    icon={m.attachment.mime.startsWith('audio/')?'headphones':'file'} variant="tonal" disabled={busy} onPress={()=>void download(m)} style={styles.attachment}/>}
                  {!m.deletedAt&&!!m.reactions.length&&<View style={styles.reactions}>
                    {reactions.filter(emoji=>m.reactions.some(r=>r.emoji===emoji)).map(emoji=>
                      <Button key={emoji} theme={c} label={emoji+' '+m.reactions.filter(r=>r.emoji===emoji).length} variant="tonal"
                        onPress={()=>void react(m,emoji)} disabled={!connected}/>)}
                  </View>}
                </View>
              </View>;
            }}/>
          <View style={[styles.composeBox,{borderColor:c.line,backgroundColor:c.panel}]}>
            {preview&&<View style={[styles.context,{backgroundColor:c.field,borderColor:c.accent}]}>
              <View style={styles.rowMain}>
                <Text style={[styles.contextTitle,{color:c.accent}]}>{editing?'Tahrirlash':'Javob berish'}</Text>
                <Text style={[styles.rowDetail,{color:c.muted}]} numberOfLines={1}>{messageText(preview)}</Text>
              </View>
              <Button theme={c} label="Bekor qilish" icon="x" iconOnly disabled={busy} onPress={()=>{if(editing)setDraft('');setReplyTo(null);setEditing(null);}}/>
            </View>}
            {recording&&<View style={[styles.recording,{backgroundColor:c.dangerBg}]}>
              <Icon name="mic" color={c.danger} size={16}/>
              <Text accessibilityLiveRegion="polite" style={[styles.contextTitle,{color:c.danger}]}>Ovoz yozilmoqda</Text>
            </View>}
            <View style={styles.compose}>
              {!editing&&<Button theme={c} label="Fayl biriktirish" icon="paperclip" iconOnly variant="tonal"
                onPress={()=>void pickMedia()} disabled={busy||recording}/>}
              <TextInput ref={composer} accessibilityLabel="Xabar matni" placeholder="Xabar yozing…" placeholderTextColor={c.muted}
                value={draft} multiline maxLength={4096} onChangeText={value=>{
                  setDraft(value);socket.current?.volatile.emit('typing:update',{conversationId:active.id,typing:!!value});
                }} style={[fieldStyle,styles.messageInput]}/>
              {!editing&&<Button theme={c} label={recording?'Ovozni yuborish':'Ovoz yozish'} icon={recording?'stop-circle':'mic'}
                iconOnly variant={recording?'danger':'plain'} onPress={()=>void voice()} disabled={busy}/>}
              {(editing||draft.trim().length>0)&&<Button theme={c} label={editing?'Xabarni saqlash':'Xabar yuborish'} icon={editing?'check':'send'}
                iconOnly variant="primary" onPress={()=>void send()} disabled={busy||recording||!connected||!draft.trim()}/>}
            </View>
          </View>
        </>}
      </KeyboardAvoidingView>}

      {!!notice&&!profile&&<View style={[styles.notice,{backgroundColor:c.panel,borderColor:c.line}]}>
        <Text accessibilityRole="alert" style={[styles.noticeText,{color:c.text}]}>{notice}</Text>
        <Button theme={c} label="Xabarni yopish" icon="x" iconOnly onPress={()=>setNotice('')}/>
      </View>}
    </View>

    {session&&profile&&<Modal transparent animationType="slide" onRequestClose={()=>{if(!busy)setProfile(null);}}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS==='ios'?'padding':'height'} keyboardVerticalOffset={insets.top}>
        <Pressable importantForAccessibility="no" style={StyleSheet.absoluteFillObject} onPress={()=>{if(!busy)setProfile(null);}}/>
        <SafeAreaView edges={['bottom']} style={[styles.sheet,{backgroundColor:c.panel}]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
            <View style={styles.sheetHeader}>
              <Text accessibilityRole="header" style={[styles.sheetTitle,{color:c.text}]}>Mening profilim</Text>
              <Button theme={c} label="Profilni yopish" icon="x" iconOnly variant="tonal" onPress={()=>setProfile(null)} disabled={busy}/>
            </View>
            <View style={[styles.identity,{backgroundColor:c.field}]}>
              <Avatar name={name(session.user)} theme={c} size={54}/>
              <View style={styles.rowMain}>
                <Text style={[styles.personName,{color:c.text}]}>{name(session.user)}</Text>
                <Text style={[styles.rowDetail,{color:c.muted}]}>@{session.user.username}</Text>
                {session.user.email&&<Text style={[styles.rowDetail,{color:c.muted}]}>{session.user.email}</Text>}
              </View>
            </View>
            {profileFields.map(({key,label,limit})=><View key={key} style={styles.profileField}>
              <Text style={[styles.fieldLabel,{color:c.text}]}>{label}</Text>
              <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} value={profile[key]}
                editable={!busy} maxLength={limit} multiline={key==='bio'} onChangeText={value=>setProfile({...profile,[key]:value})}
                style={[fieldStyle,key==='bio'&&styles.bio]}/>
            </View>)}
            {!!notice&&<Text accessibilityRole="alert" style={[styles.hint,{color:c.danger}]}>{notice}</Text>}
            <View style={[styles.profileSetting,{borderColor:c.line}]}>
              <Icon name="moon" color={c.accent}/>
              <Text style={[styles.fieldLabel,styles.rowMain,{color:c.text}]}>Qorong‘i mavzu</Text>
              <Switch accessibilityLabel="Qorong‘i mavzu" value={dark} onValueChange={changeTheme} trackColor={{true:c.accent,false:c.line}}/>
            </View>
            <View style={styles.profileActions}>
              <Button theme={c} label="Bildirishnomalar" icon="bell" variant="tonal" disabled={busy}
                onPress={()=>{setProfile(null);void enablePush();}} style={styles.growButton}/>
              <Button theme={c} label="Hisobdan chiqish" icon="log-out" variant="danger" disabled={busy}
                onPress={()=>void logout()} style={styles.growButton}/>
            </View>
          </ScrollView>
          <View style={[styles.saveBar,{borderColor:c.line}]}>
            <Button theme={c} label="Profilni saqlash" icon="check" variant="primary" onPress={()=>void saveProfile()} disabled={!profile.firstName.trim()} busy={busy}/>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>}

    {session&&selected&&<Modal transparent animationType="slide" onRequestClose={()=>setSelected(null)}>
      <View style={styles.overlay}>
        <Pressable importantForAccessibility="no" style={StyleSheet.absoluteFillObject} onPress={()=>setSelected(null)}/>
        <SafeAreaView edges={['bottom']} style={[styles.sheet,{backgroundColor:c.panel}]}>
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <View style={styles.sheetHeader}>
              <Text accessibilityRole="header" style={[styles.sheetTitle,{color:c.text}]}>Xabar amallari</Text>
              <Button theme={c} label="Xabar amallarini yopish" icon="x" iconOnly variant="tonal" onPress={()=>setSelected(null)}/>
            </View>
            <Text numberOfLines={2} style={[styles.messagePreview,{backgroundColor:c.field,color:c.muted}]}>{messageText(selected)}</Text>
            <View style={styles.reactions}>
              {reactions.map(emoji=><Button key={emoji} theme={c} label={emoji} variant="tonal" disabled={!connected}
                onPress={()=>{void react(selected,emoji);setSelected(null);}}/>)}
            </View>
            <View style={styles.profileActions}>
              <Button theme={c} label="Javob berish" icon="corner-up-left" variant="tonal" onPress={()=>{
                if(editing)setDraft('');setEditing(null);setReplyTo(selected);setSelected(null);
              }} style={styles.growButton}/>
              {selected.senderId===session.user.id&&<>
                {!selected.attachment&&<Button theme={c} label="Tahrirlash" icon="edit-2" variant="tonal" disabled={!connected}
                  onPress={()=>{setReplyTo(null);setEditing(selected);setDraft(selected.content);setSelected(null);}} style={styles.growButton}/>}
                <Button theme={c} label="O‘chirish" icon="trash-2" variant="danger" disabled={!connected}
                  onPress={()=>remove(selected)} style={styles.growButton}/>
              </>}
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>}
  </SafeAreaView>;
}

const styles=StyleSheet.create({
  flex:{flex:1},
  frame:{flex:1,width:'100%',maxWidth:740,alignSelf:'center'},
  inboxHeader:{paddingHorizontal:16,paddingTop:9,paddingBottom:8,gap:8},
  logo:{width:34,height:34,borderRadius:11},
  status:{flexDirection:'row',alignItems:'center',gap:5,flexShrink:1},
  dot:{width:6,height:6,borderRadius:3},
  statusText:{fontSize:12,fontWeight:'600',flexShrink:1},
  inboxTitleRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'},
  inboxTitle:{fontSize:26,fontWeight:'800',letterSpacing:-.8,flexShrink:1},
  searchField:{borderWidth:1,borderRadius:16,minHeight:52,flexDirection:'row',alignItems:'center',paddingLeft:13,paddingRight:3,gap:8},
  searchInput:{flex:1,minWidth:0,minHeight:50,fontSize:15,paddingVertical:8,paddingRight:5},
  filters:{flexDirection:'row',flexWrap:'wrap',gap:7},
  filter:{minHeight:44,borderWidth:1,borderRadius:23,paddingHorizontal:13,paddingVertical:9,justifyContent:'center'},
  filterLabel:{fontSize:13,fontWeight:'700'},
  inboxList:{flexGrow:1,paddingHorizontal:16,paddingBottom:14,gap:7},
  row:{flexDirection:'row',alignItems:'center',gap:11,minHeight:70,padding:10,borderRadius:17,borderWidth:1},
  rowMain:{flex:1,minWidth:0,gap:3},
  personName:{fontSize:16,fontWeight:'700'},
  rowDetail:{fontSize:14,lineHeight:19},
  rowAside:{flexShrink:0,alignItems:'flex-end',gap:4},
  timestamp:{fontSize:11,fontVariant:['tabular-nums']},
  badge:{minWidth:23,overflow:'hidden',paddingVertical:3,paddingHorizontal:6,borderRadius:11,fontWeight:'800',textAlign:'center',fontSize:11},
  empty:{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:18,paddingVertical:30,gap:9},
  emptyIcon:{width:65,height:65,borderRadius:23,alignItems:'center',justifyContent:'center',marginBottom:5},
  emptyTitle:{textAlign:'center',fontSize:19,fontWeight:'700'},
  hint:{textAlign:'center',fontSize:14,lineHeight:21,maxWidth:290},
  loader:{flex:1,marginVertical:24},
  nav:{flexDirection:'row',borderTopWidth:1,paddingHorizontal:12,paddingVertical:6,gap:7},
  navItem:{flex:1,minWidth:0,minHeight:54,alignItems:'center',justifyContent:'center',gap:3,borderRadius:15,paddingHorizontal:4,paddingVertical:5},
  navLabel:{fontSize:12,fontWeight:'700',textAlign:'center'},
  chatHeader:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8,paddingVertical:8,borderBottomWidth:1},
  chatTitle:{fontSize:17,fontWeight:'800'},
  chatSearchField:{marginHorizontal:18,marginVertical:12},
  chat:{paddingHorizontal:12,paddingVertical:13,gap:7,flexGrow:1,justifyContent:'flex-end'},
  older:{alignSelf:'center',marginBottom:4},
  messageRow:{gap:8},
  day:{alignSelf:'center',overflow:'hidden',borderRadius:12,fontSize:12,fontWeight:'600',paddingVertical:4,paddingHorizontal:10},
  bubble:{paddingHorizontal:10,borderRadius:17,maxWidth:'92%',minWidth:74,borderWidth:1},
  mine:{alignSelf:'flex-end',borderBottomRightRadius:6},
  theirs:{alignSelf:'flex-start',borderBottomLeftRadius:6},
  quote:{borderLeftWidth:2,paddingLeft:8,marginBottom:7,fontSize:13,lineHeight:18},
  messageText:{fontSize:15,lineHeight:21},
  messageMeta:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'flex-end',gap:4},
  messageBody:{minHeight:48,paddingVertical:5,justifyContent:'center',gap:2},
  reactions:{flexDirection:'row',flexWrap:'wrap',gap:6,paddingBottom:7},
  attachment:{alignSelf:'flex-start',marginTop:6},
  composeBox:{borderTopWidth:1,paddingHorizontal:9,paddingVertical:8,gap:7},
  compose:{flexDirection:'row',alignItems:'flex-end',gap:4},
  input:{minHeight:48,borderWidth:1,borderRadius:13,paddingHorizontal:12,paddingVertical:9,fontSize:16},
  messageInput:{flex:1,minWidth:0,maxHeight:116,textAlignVertical:'center'},
  context:{flexDirection:'row',alignItems:'center',borderLeftWidth:3,borderRadius:12,paddingLeft:10,gap:4},
  contextTitle:{fontSize:13,fontWeight:'700'},
  recording:{flexDirection:'row',alignItems:'center',gap:8,borderRadius:11,padding:9},
  overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#07160DB3'},
  sheet:{borderTopLeftRadius:28,borderTopRightRadius:28,maxHeight:'92%',width:'100%',maxWidth:570,alignSelf:'center'},
  sheetContent:{padding:18,gap:12},
  saveBar:{paddingHorizontal:18,paddingVertical:8,borderTopWidth:1},
  sheetHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
  sheetTitle:{fontSize:24,fontWeight:'800',letterSpacing:-.5,flexShrink:1},
  identity:{flexDirection:'row',alignItems:'center',gap:12,padding:11,borderRadius:16},
  profileField:{gap:6},
  fieldLabel:{fontSize:14,fontWeight:'700'},
  bio:{minHeight:72,textAlignVertical:'top'},
  profileSetting:{flexDirection:'row',alignItems:'center',gap:8,borderTopWidth:1,paddingTop:7},
  profileActions:{flexDirection:'row',flexWrap:'wrap',gap:7},
  growButton:{flexGrow:1},
  messagePreview:{borderRadius:13,padding:10,fontSize:14,lineHeight:20},
  notice:{marginHorizontal:9,marginBottom:6,borderWidth:1,borderRadius:14,paddingLeft:10,flexDirection:'row',alignItems:'center',gap:5},
  noticeText:{flex:1,fontSize:14,lineHeight:20},
});
