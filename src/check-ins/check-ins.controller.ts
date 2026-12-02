import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CheckInsService } from './check-ins.service';
import { CheckInResponseDto } from './dto/check-in-response.dto';
import { CreateCheckInDto } from './dto/create-check-in.dto';
import { ListCheckInsQueryDto } from './dto/list-check-ins-query.dto';

@ApiTags('check-ins')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token.' })
@ApiResponse({ status: 404, description: 'Goal not found.' })
@Controller('goals/:id/check-ins')
export class CheckInsController {
  constructor(private readonly checkInsService: CheckInsService) {}

  @Post()
  @ApiOperation({ summary: 'Check in on a goal for one calendar day' })
  @ApiResponse({ status: 201, type: CheckInResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid or future date.' })
  @ApiResponse({
    status: 409,
    description: 'Day already checked in, or the goal is archived.',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) goalId: string,
    @Body() dto: CreateCheckInDto,
  ): Promise<CheckInResponseDto> {
    return this.checkInsService.create(user.id, goalId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List the check-ins of one month' })
  @ApiResponse({ status: 200, type: [CheckInResponseDto] })
  @ApiResponse({ status: 400, description: 'Validation failed.' })
  findByMonth(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) goalId: string,
    @Query() query: ListCheckInsQueryDto,
  ): Promise<CheckInResponseDto[]> {
    return this.checkInsService.findByMonth(user.id, goalId, query);
  }
}
