/** 页面之间整页跳转；自动跳转用 replace，后退键不会回到中转页。写成对象，测试里可以替换 */
export const navigate = {
  assign(url: string): void {
    window.location.assign(url)
  },
  replace(url: string): void {
    window.location.replace(url)
  },
  reload(): void {
    window.location.reload()
  },
}
