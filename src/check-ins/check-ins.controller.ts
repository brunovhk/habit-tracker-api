import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ParseCalendarDatePipe } from '../common/date/parse-calendar-date.pipe';
import { CheckInsService } from './check-ins.service';
import { CheckInResponseDto } from './dto/check-in-response.dto';
import { CreateCheckInDto } from './dto/create-check-in.dto';
import { ListCheckInsQueryDto } from './dto/list-check-ins-query.dto';
import { ErrorResponseDto } from '../common/dto/error-response.dto';

@ApiTags('check-ins')
@ApiBearerAuth()
@ApiResponse({
  status: 401,
  type: ErrorResponseDto,
  description: 'Missing or invalid access token.',
})
@ApiResponse({
  status: 404,
  type: ErrorResponseDto,
  description: 'Goal not found.',
})
@Controller('goals/:id/check-ins')
export class CheckInsController {
  constructor(private readonly checkInsService: CheckInsService) {}

  @Post()
  @ApiOperation({ summary: 'Check in on a goal for one calendar day' })
  @ApiResponse({ status: 201, type: CheckInResponseDto })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'Invalid or future date.',
  })
  @ApiResponse({
    status: 409,
    type: ErrorResponseDto,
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
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'Validation failed.',
  })
  findByMonth(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) goalId: string,
    @Query() query: ListCheckInsQueryDto,
  ): Promise<CheckInResponseDto[]> {
    return this.checkInsService.findByMonth(user.id, goalId, query);
  }

  @Delete(':date')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete the check-in of one calendar day' })
  @ApiParam({ name: 'date', example: '2026-12-01' })
  @ApiResponse({ status: 204, description: 'Check-in deleted.' })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'Invalid id or date.',
  })
  @ApiResponse({
    status: 404,
    type: ErrorResponseDto,
    description: 'Goal or check-in not found.',
  })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) goalId: string,
    @Param('date', ParseCalendarDatePipe) date: string,
  ): Promise<void> {
    return this.checkInsService.remove(user.id, goalId, date);
  }
}
