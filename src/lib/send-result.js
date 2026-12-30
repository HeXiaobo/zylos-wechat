/**
 * Classify a sendmessage response without comparing message_id values, which
 * may exceed JavaScript's safe integer range.
 * @returns {'ok'|'api'|'not_delivered'}
 */
export function getSendResultError(response) {
  if (response && typeof response === 'object' && response.ret !== undefined && response.ret !== 0) {
    return 'api';
  }
  const messageId = response && typeof response === 'object' ? response.message_id : undefined;
  if (!response || typeof response !== 'object' || messageId === undefined || messageId === null || messageId === '' || messageId === 0 || (typeof messageId === 'object' && Object.keys(messageId).length === 0)) {
    return 'not_delivered';
  }
  return 'ok';
}
