/**
 * What is left when a screen cannot be drawn.
 *
 * Without it one record a screen trips over takes the whole app off the page,
 * and a blank page says nothing about whether the collection still exists. It
 * does: it is in the database, untouched, and the export here is the way to
 * hold a copy of it before trying anything else.
 */

import { Component, type ReactNode } from 'react'
import { buildBackup, shareBackup } from '~/data/backup'
import { getState } from '~/data/store'
import { Banner } from './Banner'
import { Button } from './Button'

type Props = {
  children: ReactNode
  /** Where we are. Going somewhere else tries again. */
  place?: string
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.place !== this.props.place) {
      this.setState({ failed: false })
    }
  }

  override render() {
    if (!this.state.failed) return this.props.children

    return (
      <div className="flex max-w-prose flex-col gap-4 p-4">
        <Banner tone="warning">
          This screen could not be drawn. Your plants and their history are still on this device.
        </Banner>
        <div className="flex flex-wrap gap-3">
          <Button variant="accent" icon="sync" onClick={() => window.location.reload()}>
            Reload
          </Button>
          {getState().status === 'ready' ? (
            <Button
              variant="outline"
              icon="download"
              onClick={() => void shareBackup(buildBackup(getState()))}
            >
              Export everything
            </Button>
          ) : null}
        </div>
      </div>
    )
  }
}
