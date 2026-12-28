import { copyTextToClipboard } from '@/lib/format';

export const ORGANIZER_NOTE =
  'Hi! I follow local meetups in Tapok using open event feeds. If you add an OpenAjang link to your event page (https://openajang.nedpals.xyz/builder/), attendees can save it offline and pick up venue changes and updates.';

export function copyOrganizerNote(): Promise<boolean> {
  return copyTextToClipboard(ORGANIZER_NOTE);
}
