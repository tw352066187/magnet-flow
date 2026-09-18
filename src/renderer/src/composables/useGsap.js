import { onUnmounted } from 'vue'
import { gsap } from '@renderer/utils/motion'

/** 组件卸载时 revert 本页创建的 tween / ScrollTrigger */
export function useGsapContext() {
  let ctx = null

  onUnmounted(() => {
    ctx?.revert()
    ctx = null
  })

  return {
    run(fn, scope) {
      ctx?.revert()
      ctx = gsap.context(fn, scope)
      return ctx
    },
    add(fn) {
      if (!ctx) {
        ctx = gsap.context(() => {})
      }
      return ctx.add(fn)
    },
    revert() {
      ctx?.revert()
      ctx = null
    },
  }
}
