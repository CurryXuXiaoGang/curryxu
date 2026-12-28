import { join } from 'node:path'

/** 第二份构建：一个都没配置的构建。放在缓存目录，不会被发布 */
export const NO_LINKS_DIST = join(import.meta.dirname, '../../node_modules/.cache/e2e-no-links')
