import { Controller, Get, HttpStatus, Redirect } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from './auth/decorators/public.decorator';
import { SWAGGER_PATH } from './config/swagger.config';

@ApiTags('app')
@Controller()
export class AppController {
  /** The root has no resource of its own, so it sends visitors to the documentation. */
  @Public()
  @Get()
  @Redirect(`/${SWAGGER_PATH}`, HttpStatus.FOUND)
  @ApiOperation({ summary: 'Redirect to the API documentation' })
  @ApiResponse({ status: 302, description: 'Redirects to Swagger UI.' })
  redirectToDocs(): void {}
}
