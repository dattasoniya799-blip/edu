import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../common/decorators';
import { KpEdgesQueryDto, KpNodesQueryDto } from './kp.dto';
import { KpService } from './kp.service';

/** 知识图谱只读接口(openapi:[student/teacher/admin]) */
@Controller('kp')
@Roles('teacher', 'admin', 'student')
export class KpController {
  constructor(private readonly kp: KpService) {}

  @Get('graphs')
  graphs() {
    return this.kp.graphs();
  }

  @Get('nodes')
  nodes(@Query() q: KpNodesQueryDto) {
    return this.kp.nodes(q);
  }

  @Get('edges')
  edges(@Query() q: KpEdgesQueryDto) {
    return this.kp.edges(q);
  }
}
