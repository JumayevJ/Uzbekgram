import { BadRequestException, Controller, ForbiddenException, Get, Param, Post, Body, Req, Res, UploadedFile, UseGuards, UseInterceptors, NotFoundException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { AuthGuard, AuthorizedRequest } from './auth';
import { ChatService } from './chat';
import { ChatGateway } from './gateway';
import { PrismaService } from './prisma';

const MAX_BYTES=8*1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const formats: Record<string,{extension:string;label:string;check:(b:Buffer)=>boolean}>={
  'image/jpeg':{extension:'jpg',label:'Rasm',check:b=>b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255},
  'image/png':{extension:'png',label:'Rasm',check:b=>b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))},
  'video/mp4':{extension:'mp4',label:'Video',check:b=>b.length>=12&&b.toString('ascii',4,8)==='ftyp'},
  'audio/mp4':{extension:'m4a',label:'Ovozli xabar',check:b=>b.length>=12&&b.toString('ascii',4,8)==='ftyp'},
  'audio/mpeg':{extension:'mp3',label:'Audio',check:b=>b.length>=4&&(b.toString('ascii',0,3)==='ID3'||(b[0]===255&&(b[1]&224)===224))},
  'audio/ogg':{extension:'ogg',label:'Audio',check:b=>b.toString('ascii',0,4)==='OggS'},
};
@UseGuards(AuthGuard)
@Controller('api')
export class MediaController {
  constructor(private readonly chats:ChatService,private readonly gateway:ChatGateway,private readonly prisma:PrismaService){}
  @Post('conversations/:id/media')
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:MAX_BYTES,files:1,fields:2,parts:3,fieldSize:1024}}))
  async upload(@Req() req:AuthorizedRequest,@Param('id') id:string,@Body() body:any,@UploadedFile() file?:{buffer:Buffer;mimetype:string;size:number}){
    await this.chats.requireMember(req.authUser.id,id);
    const format=file&&Object.hasOwn(formats,file.mimetype)?formats[file.mimetype]:undefined;
    if(!file||!format||!file.size||file.size>MAX_BYTES||!format.check(file.buffer))throw new BadRequestException('Unsupported or invalid media (maximum 8 MiB)');
    const {message,isNew,members}=await this.chats.send(req.authUser.id,{conversationId:id,clientId:body?.clientId,content:format.label},{mime:file.mimetype,size:file.size,data:file.buffer});
    if(isNew)this.gateway.publishNew(message,members);
    return message;
  }
  @Get('messages/:id/media')
  async download(@Req() req:AuthorizedRequest,@Param('id') id:string,@Res() res:Response){
    if(!UUID.test(id))throw new BadRequestException('Invalid identifier');
    const row=await this.prisma.message.findFirst({where:{id,deletedAt:null,conversation:{members:{some:{userId:req.authUser.id}}}},select:{attachment:true}});
    if(!row)throw new ForbiddenException('Message not accessible');
    if(!row.attachment)throw new NotFoundException('No attachment');
    const format=formats[row.attachment.mime];
    if(!format)throw new NotFoundException('No attachment');
    res.setHeader('Content-Type','application/octet-stream');
    res.setHeader('Content-Disposition',`attachment; filename="uzbekgram-${id}.${format.extension}"`);
    res.setHeader('Content-Length',row.attachment.size);
    res.send(Buffer.from(row.attachment.data));
  }
}
