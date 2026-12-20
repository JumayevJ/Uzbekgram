// Keep Firebase config outside version control. It is optional for text/media chat.
module.exports=({config})=>({
  ...config,
  android:{...config.android,...(process.env.GOOGLE_SERVICES_JSON?{googleServicesFile:process.env.GOOGLE_SERVICES_JSON}:{})},
  extra:{...config.extra,...(process.env.EXPO_PUBLIC_PROJECT_ID?{eas:{projectId:process.env.EXPO_PUBLIC_PROJECT_ID}}:{})},
});
