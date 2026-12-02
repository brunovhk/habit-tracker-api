import { Module } from '@nestjs/common';
import { GoalsModule } from '../goals/goals.module';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

@Module({
  imports: [GoalsModule],
  controllers: [StatsController],
  providers: [StatsService],
})
export class StatsModule {}
