import { join } from 'node:path'

/** 第二份构建：链接配置就是仓库缺省值（首个版本发布时的样子）。放在缓存目录，不会被发布 */
export const NO_LINKS_DIST = join(import.meta.dirname, '../../node_modules/.cache/e2e-no-links')
