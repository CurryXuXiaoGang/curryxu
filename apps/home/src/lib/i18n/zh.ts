export const zh = {
  skipToContent: '跳到正文',
  serviceUnavailable: '服务暂时不可用，请稍后重试',
  retry: '重试',
  termsTitle: '用户协议',
  privacyTitle: '隐私政策',
  legalVersion: '版本',
  legalLoading: '正在加载协议内容',
  legalLoadFailed: '协议内容暂时无法加载，请稍后重试',
}

export type MessageKey = keyof typeof zh
/** 键以中文字典为准，英文少一个键就通不过类型检查。 */
export type Messages = Record<MessageKey, string>
