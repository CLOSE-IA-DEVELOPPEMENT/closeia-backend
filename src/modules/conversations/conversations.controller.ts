import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { RagChatEvent } from '../../rag/rag.service';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { CreateMessageDto } from './dto/create-message.dto';
import { MessagePageQueryDto } from './dto/message-page-query.dto';
import { UpdateConversationDto } from './dto/update-conversation.dto';
import { ConversationsService } from './conversations.service';

@Controller('conversations')
@Permissions('chat.use')
export class ConversationsController {
  private readonly logger = new Logger(ConversationsController.name);

  constructor(private readonly conversations: ConversationsService) {}

  @Post()
  create(
    @Body() dto: CreateConversationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.conversations.create(dto, actor);
  }

  @Get()
  findAll(
    @Query() query: MessagePageQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.conversations.findAll(actor, query);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.conversations.findOne(id, actor);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConversationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.conversations.update(id, dto, actor);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.conversations.remove(id, actor);
  }

  @Get(':id/messages')
  listMessages(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: MessagePageQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.conversations.listMessages(id, actor, query);
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async streamMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMessageDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const abort = new AbortController();
    const close = () => {
      if (!response.writableEnded) abort.abort();
    };
    request.on('aborted', close);
    response.on('close', close);

    let stream: AsyncIterable<RagChatEvent>;
    try {
      stream = await this.conversations.prepareMessageStream(
        id,
        dto.question,
        actor,
        abort.signal,
        dto.language,
        dto.clientMessageId,
      );
    } catch (error) {
      request.off('aborted', close);
      response.off('close', close);
      throw error;
    }

    response.status(HttpStatus.OK);
    response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('Connection', 'keep-alive');
    response.setHeader('X-Accel-Buffering', 'no');
    response.flushHeaders();

    // Signal de vie toutes les 15 s : la génération peut mettre longtemps à démarrer et
    // les passerelles ou le mobile coupent une connexion silencieuse.
    const heartbeat = setInterval(() => {
      if (!response.writableEnded && !response.destroyed) {
        response.write(': ping\n\n');
      }
    }, 15_000);

    try {
      for await (const event of stream) {
        if (abort.signal.aborted || response.destroyed) break;
        response.write(
          `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Erreur lors de l’envoi du flux de chat (${id}).`,
        error instanceof Error ? error.stack : String(error),
      );
      if (!abort.signal.aborted && !response.destroyed) {
        response.write(
          `event: error\ndata: ${JSON.stringify({
            code: 'CHAT_PERSISTENCE_FAILED',
            message: 'La réponse n’a pas pu être enregistrée.',
          })}\n\n`,
        );
      }
    } finally {
      clearInterval(heartbeat);
      request.off('aborted', close);
      response.off('close', close);
      if (!response.writableEnded && !response.destroyed) response.end();
    }
  }
}
