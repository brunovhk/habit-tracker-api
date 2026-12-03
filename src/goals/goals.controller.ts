import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { CreateGoalDto } from './dto/create-goal.dto';
import { GoalResponseDto } from './dto/goal-response.dto';
import { ListGoalsQueryDto } from './dto/list-goals-query.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';
import { GoalsService } from './goals.service';
import { ErrorResponseDto } from '../common/dto/error-response.dto';

@ApiTags('goals')
@ApiBearerAuth()
@ApiResponse({
  status: 401,
  type: ErrorResponseDto,
  description: 'Missing or invalid access token.',
})
@Controller('goals')
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a goal' })
  @ApiResponse({ status: 201, type: GoalResponseDto })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'Validation failed.',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateGoalDto,
  ): Promise<GoalResponseDto> {
    return this.goalsService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List your goals, newest first' })
  @ApiResponse({ status: 200, type: [GoalResponseDto] })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'Validation failed.',
  })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListGoalsQueryDto,
  ): Promise<GoalResponseDto[]> {
    return this.goalsService.findAll(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one goal' })
  @ApiResponse({ status: 200, type: GoalResponseDto })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'The id is not a UUID.',
  })
  @ApiResponse({
    status: 404,
    type: ErrorResponseDto,
    description: 'Goal not found.',
  })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GoalResponseDto> {
    return this.goalsService.findOne(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update or archive a goal' })
  @ApiResponse({ status: 200, type: GoalResponseDto })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'Validation failed.',
  })
  @ApiResponse({
    status: 404,
    type: ErrorResponseDto,
    description: 'Goal not found.',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGoalDto,
  ): Promise<GoalResponseDto> {
    return this.goalsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Permanently delete a goal and its check-ins' })
  @ApiResponse({ status: 204, description: 'Goal deleted.' })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'The id is not a UUID.',
  })
  @ApiResponse({
    status: 404,
    type: ErrorResponseDto,
    description: 'Goal not found.',
  })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.goalsService.remove(user.id, id);
  }
}
