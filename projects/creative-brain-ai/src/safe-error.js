// Remove chaves e tokens de mensagens antes de exibi-las ou registrá-las.
export function redactSecrets(text) {
  return String(text ?? '')
    .replace(/AIza[\w-]{20,}/g, '[CHAVE OCULTA]')
    .replace(/ya29\.[\w.-]+/g, '[TOKEN OCULTO]')
    .replace(/1\/\/[\w.-]{20,}/g, '[TOKEN OCULTO]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[CHAVE OCULTA]');
}

export function safeErrorMessage(error) {
  return redactSecrets(error?.message || 'Erro desconhecido');
}
