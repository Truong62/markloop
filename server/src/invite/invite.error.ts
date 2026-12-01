import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export const InviteNotFoundException = new NotFoundException('Invite not found or has expired');

export const InviteAlreadyAcceptedException = new UnprocessableEntityException([
  { message: 'This invite has already been used', path: 'token' },
]);

export const InviteEmailMismatchException = new UnprocessableEntityException([
  { message: 'This invite was sent to a different email — sign in with the invited account', path: 'token' },
]);
