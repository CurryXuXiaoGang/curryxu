export const zh = {
  skipToContent: '跳到正文',
  serviceUnavailable: '服务暂时不可用，请稍后重试',
  retry: '重试',
  termsTitle: '用户协议',
  privacyTitle: '隐私政策',
  legalVersion: '版本',
  legalLoading: '正在加载协议内容',
  legalLoadFailed: '协议内容暂时无法加载，请稍后重试',
  signIn: '登录',
  signingIn: '正在登录…',
  email: '邮箱',
  password: '密码',
  showPassword: '显示密码',
  hidePassword: '隐藏密码',
  emailInvalid: '请输入正确的邮箱地址',
  passwordRequired: '请输入密码',
  forgotPassword: '忘记密码？',
  noAccount: '还没有账号？',
  goRegister: '去注册',
  signInRequired: '需要登录后才能访问该页面',
  passwordReset: '密码已重置，请用新密码登录',
  checkingSignIn: '正在检查登录状态',
  signedIn: '已登录',
  continueOn: '继续前往',
  termsUpdated: '用户协议已更新',
}

export type MessageKey = keyof typeof zh
/** 键以中文字典为准，英文少一个键就通不过类型检查。 */
export type Messages = Record<MessageKey, string>
