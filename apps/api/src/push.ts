import {BadRequestException,Body,Controller,Injectable,Logger,Post,Req,UseGuards} from '@nestjs/common';
import {AuthGuard,AuthorizedRequest,bearerFromHeader} from './auth';
import {PrismaService} from './prisma';

@Injectable()
export class PushService {
  private readonly logger=new Logger(PushService.name);
  constructor(private readonly prisma:PrismaService){}
  async notify(users:string[]){
    // Opt-in provider only: local development never sends private device tokens externally.
    if(process.env.EXPO_PUSH_ENABLED!=='true'||!users.length)return;
    try{
      const devices=await this.prisma.pushDevice.findMany({where:{session:{userId:{in:users},revokedAt:null,expiresAt:{gt:new Date()}}},take:100,select:{token:true}});
      if(!devices.length)return;
      const response=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'Content-Type':'application/json',...(process.env.EXPO_PUSH_ACCESS_TOKEN?{Authorization:'Bearer '+process.env.EXPO_PUSH_ACCESS_TOKEN}:{})},body:JSON.stringify(devices.map(d=>({to:d.token,title:'Uzbekgram',body:'Yangi xabar keldi',sound:'default',channelId:'messages'}))),signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw new Error('Push provider request failed');
      const result=await response.json() as {data?:{status:string;details?:{error?:string}}[]};
      if(Array.isArray(result.data))for(const [i,ticket] of result.data.entries())if(ticket.details?.error==='DeviceNotRegistered'&&devices[i])await this.prisma.pushDevice.deleteMany({where:{token:devices[i].token}});
    }catch{this.logger.warn('Push notification delivery request failed');}
  }
}

@UseGuards(AuthGuard)
@Controller('api/push')
export class PushController {
  constructor(private readonly prisma:PrismaService){}
  @Post('register')
  async register(@Req() req:AuthorizedRequest,@Body() body:any){
    if(!bearerFromHeader(req.headers.authorization))throw new BadRequestException('Mobile session required');
    const token=body?.token;
    if(typeof token!=='string'||! /^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]{10,200}\]$/.test(token))throw new BadRequestException('Invalid push token');
    const count=await this.prisma.pushDevice.count({where:{sessionId:req.authSessionId}});
    const existing=await this.prisma.pushDevice.findUnique({where:{token}});
    if(count>=5&&existing?.sessionId!==req.authSessionId)throw new BadRequestException('Device limit reached');
    await this.prisma.pushDevice.upsert({where:{token},create:{token,sessionId:req.authSessionId},update:{sessionId:req.authSessionId}});
    return {ok:true};
  }
}
