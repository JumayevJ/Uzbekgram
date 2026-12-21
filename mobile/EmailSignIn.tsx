import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { serverUrl } from './server-url';

type Palette = { bg:string; panel:string; field:string; text:string; muted:string; line:string; accent:string };
type Attempt = { attemptId:string; resendAfter:number };
type Props = {
  colors:Palette;
  server:string;
  defaultServer:string;
  onServerChange:(server:string)=>void;
  start:(origin:string,email:string)=>Promise<Attempt>;
  verify:(origin:string,attemptId:string,code:string)=>Promise<void>;
};

export default function EmailSignIn({colors,server,defaultServer,onServerChange,start,verify}:Props) {
  const [email,setEmail] = useState('');
  const [code,setCode] = useState('');
  const [attempt,setAttempt] = useState<(Attempt & {origin:string}) | null>(null);
  const [seconds,setSeconds] = useState(0);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [showServer,setShowServer] = useState(false);
  const codeInput = useRef<TextInput>(null);

  useEffect(()=>{
    if(!attempt)return;
    const timer=setTimeout(()=>codeInput.current?.focus(),150);
    return ()=>clearTimeout(timer);
  },[attempt]);
  useEffect(()=>{
    if(seconds<=0)return;
    const timer=setTimeout(()=>setSeconds(value=>value-1),1000);
    return ()=>clearTimeout(timer);
  },[seconds]);

  async function sendCode() {
    if(busy)return;
    setBusy(true);setError('');
    try {
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))throw new Error('To‘g‘ri email manzilini kiriting.');
      const origin=attempt?.origin??serverUrl(server||defaultServer,__DEV__);
      const next=await start(origin,email.trim());
      setAttempt({...next,origin});setSeconds(next.resendAfter);setCode('');
    } catch(failure) { setError(failure instanceof Error?failure.message:'Kod yuborilmadi.'); }
    finally { setBusy(false); }
  }

  async function submit() {
    if(!attempt){await sendCode();return;}
    if(busy||code.length!==6)return;
    setBusy(true);setError('');
    try { await verify(attempt.origin,attempt.attemptId,code); }
    catch(failure) { setError(failure instanceof Error?failure.message:'Kodni tasdiqlab bo‘lmadi.'); }
    finally { setBusy(false); }
  }

  return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={styles.flex}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen}>
      <View style={styles.brand}>
        <Image source={require('./assets/icon.png')} style={styles.logo} accessible={false} />
        <Text style={[styles.brandName,{color:colors.text}]}>uzbekgram<Text style={{color:colors.accent}}>.</Text></Text>
      </View>
      <View style={[styles.card,{backgroundColor:colors.panel,borderColor:colors.line}]}>
        <Text style={[styles.title,{color:colors.text}]}>{attempt?'Emailingizni tekshiring':'Email orqali kirish'}</Text>
        <Text style={[styles.helper,{color:colors.muted}]}>{attempt?`${email.trim()} manziliga 6 xonali kod yuborildi. Xat ko‘rinmasa, spam papkasini tekshiring.`:'Emailingizga bir martalik kod yuboramiz. Birinchi marta kirganda hisob avtomatik yaratiladi.'}</Text>
        {attempt?<>
          <Text style={[styles.label,{color:colors.text}]}>Kirish kodi</Text>
          <TextInput ref={codeInput} accessibilityLabel="Kirish kodi" editable={!busy} value={code} onChangeText={value=>setCode(value.replace(/\D/g,'').slice(0,6))} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} placeholder="000000" placeholderTextColor={colors.muted} style={[styles.input,styles.code,{backgroundColor:colors.field,borderColor:colors.line,color:colors.text}]} />
        </>:<>
          <Text style={[styles.label,{color:colors.text}]}>Email manzili</Text>
          <TextInput accessibilityLabel="Email manzili" editable={!busy} value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" autoCapitalize="none" autoCorrect={false} maxLength={254} placeholder="siz@example.com" placeholderTextColor={colors.muted} returnKeyType="go" onSubmitEditing={()=>void sendCode()} style={[styles.input,{backgroundColor:colors.field,borderColor:colors.line,color:colors.text}]} />
        </>}
        {!!error&&<Text accessibilityRole="alert" style={[styles.error,{color:colors.text,borderColor:colors.line}]}>{error}</Text>}
        <Pressable accessibilityRole="button" disabled={busy||(attempt!==null&&code.length!==6)} style={({pressed})=>[styles.primary,{opacity:(busy||pressed||!!attempt&&code.length!==6) ? .65 : 1}]} onPress={()=>void submit()}>
          <Text style={styles.primaryText}>{busy?'Kuting…':attempt?'Tasdiqlash':'Kod yuborish'}</Text>
        </Pressable>
        {attempt&&<View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={()=>{setAttempt(null);setError('');setCode('');}}><Text style={[styles.action,{color:colors.accent}]}>Emailni o‘zgartirish</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy||seconds>0} onPress={()=>void sendCode()}><Text style={[styles.action,{color:seconds>0?colors.muted:colors.accent}]}>{seconds>0?`Qayta yuborish (${seconds} s)`:'Kodni qayta yuborish'}</Text></Pressable>
        </View>}
      </View>
      {!attempt&&<>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:showServer}} onPress={()=>setShowServer(value=>!value)}><Text style={[styles.action,{color:colors.muted}]}>Server sozlamalari</Text></Pressable>
        {showServer&&<View style={styles.server}>
          <TextInput accessibilityLabel="HTTPS server manzili" value={server} onChangeText={onServerChange} keyboardType="url" autoCapitalize="none" autoCorrect={false} style={[styles.input,{backgroundColor:colors.field,borderColor:colors.line,color:colors.text}]} />
          <Pressable accessibilityRole="button" onPress={()=>{onServerChange(defaultServer);setError('');}}><Text style={[styles.action,{color:colors.accent}]}>Standart manzilni tiklash</Text></Pressable>
        </View>}
      </>}
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles=StyleSheet.create({
  flex:{flex:1}, screen:{flexGrow:1,justifyContent:'center',padding:20,gap:14},
  brand:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:4,marginBottom:6},
  logo:{width:54,height:54,borderRadius:15},brandName:{fontWeight:'900',fontSize:33,letterSpacing:-1.5,flexShrink:1},
  card:{padding:22,borderRadius:23,borderWidth:1,gap:12},title:{fontSize:27,fontWeight:'800',letterSpacing:-.6},helper:{fontSize:15,lineHeight:23,marginBottom:5},
  label:{fontSize:14,fontWeight:'700'},input:{minHeight:51,borderRadius:12,paddingHorizontal:14,borderWidth:1,fontSize:16},code:{fontSize:24,letterSpacing:8},
  error:{fontSize:14,lineHeight:20,borderWidth:1,borderRadius:10,padding:10},
  primary:{minHeight:49,justifyContent:'center',alignItems:'center',borderRadius:12,backgroundColor:'#08675e'},primaryText:{color:'#fff',fontSize:16,fontWeight:'800'},
  actions:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',columnGap:8},action:{paddingVertical:8,fontSize:13,fontWeight:'700'},server:{gap:4},
});
