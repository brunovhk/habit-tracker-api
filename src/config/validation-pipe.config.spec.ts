import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsString, Min } from 'class-validator';
import { createValidationPipe } from './validation-pipe.config';

class SampleDto {
  @IsString()
  name: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  count: number;
}

const bodyMetadata: ArgumentMetadata = {
  type: 'body',
  metatype: SampleDto,
  data: '',
};

const queryMetadata: ArgumentMetadata = {
  type: 'query',
  metatype: SampleDto,
  data: '',
};

describe('createValidationPipe', () => {
  const pipe = createValidationPipe();

  it('transforms a valid payload into a DTO instance', async () => {
    const result: unknown = await pipe.transform(
      { name: 'Read daily', count: 3 },
      bodyMetadata,
    );

    expect(result).toBeInstanceOf(SampleDto);
    expect(result).toEqual({ name: 'Read daily', count: 3 });
  });

  it('converts query string values using explicit @Type() hints', async () => {
    const result: unknown = await pipe.transform(
      { name: 'Read daily', count: '3' },
      queryMetadata,
    );

    expect(result).toBeInstanceOf(SampleDto);
    expect((result as SampleDto).count).toBe(3);
  });

  it('rejects properties that are not declared on the DTO', async () => {
    await expect(
      pipe.transform(
        { name: 'Read daily', count: 3, isAdmin: true },
        bodyMetadata,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects payloads that fail validation rules', async () => {
    await expect(
      pipe.transform({ name: 42, count: 0 }, bodyMetadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
