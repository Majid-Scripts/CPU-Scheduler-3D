'use client'

import { Component, type ReactNode } from 'react'

/** The 3D board is decorative; if WebGL is unavailable, drop it instead of taking down the simulator. */
export class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.warn('3D scene disabled:', error instanceof Error ? error.message : error)
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
