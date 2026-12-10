import { getLocale } from '@/ontobdc/shared/plugin/i18n';

/**
 * What the application tells the server about the person in every call: the language it is in (`Accept-Language`) and the time
 * zone of the computer (`X-Time-Zone`, an IANA name as `America/Sao_Paulo`), which the server keeps in their session.
 */
export function personHeaders(): Record<string, string> {
  return { 'Accept-Language': getLocale(), 'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone };
}
