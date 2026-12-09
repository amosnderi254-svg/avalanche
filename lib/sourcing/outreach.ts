import { checkPhone } from './phone';

const SENDER = 'Amos';

export interface PitchInput {
  businessName: string;
  area?: string | null;
  lang?: 'en' | 'sw';
}

/** Short first-touch message. One-to-one, honest, with a clear opt-out line. */
export function buildPitch({ businessName, area, lang = 'en' }: PitchInput): string {
  const where = area ? ` in ${area.split(',')[0].trim()}` : '';
  if (lang === 'sw') {
    return (
      `Habari ${businessName}! Naitwa ${SENDER} kutoka MyTinyverse, soko la mtandaoni ` +
      `ambapo wazazi wanauza na kununua vitu vya watoto vilivyotumika kidogo. ` +
      `Tunasaidia maduka ya watoto${where} kuorodhesha bidhaa zao bila malipo ili wazazi wa karibu wawaone. ` +
      `Je, ningependa kukueleza jinsi inavyofanya kazi? Ukipenda nisikutumie ujumbe tena, jibu STOP.`
    );
  }
  return (
    `Hi ${businessName}! I'm ${SENDER} from MyTinyverse, a Kenyan marketplace where parents buy and sell ` +
    `gently used kids' items. We're helping kids' shops${where} list their stock for free so nearby parents can find them. ` +
    `Can I share how it works? If you'd rather not hear from me, just reply STOP and I won't message again.`
  );
}

/** wa.me click-to-chat link with the message prefilled. null if no mobile number. */
export function whatsappLink(phone: string | null | undefined, message: string): string | null {
  const c = checkPhone(phone);
  if (!c.e164) return null;
  return `https://wa.me/${c.e164}?text=${encodeURIComponent(message)}`;
}
