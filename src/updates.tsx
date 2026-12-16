import { useEffect, useState } from 'react'
import { check, type Update } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'
import { getVersion } from '@tauri-apps/api/app'
import { desktop, api } from './desktop'
import { read, save } from './data'
import { Modal } from './ui'
export function Updates({ idle, enabled }: { idle: boolean; enabled: boolean }) {
  const [update, set] = useState<Update>(),
    [visible, show] = useState(false),
    [text, report] = useState(''),
    [busy, work] = useState(false),
    [version, versionIs] = useState('')
  const [system, systemInstall] = useState(false)
  useEffect(() => {
    if (!desktop) return
    getVersion().then(versionIs)
    api<boolean>('system_install').then(systemInstall)
    let checking = false
    let manualRequested = false
    let disposed = false
    async function find(manual = false) {
      if (!manual && (!enabled || Date.now() - read('lastCheck', 0) < 86400000)) return
      if (manual) {
        manualRequested = true
        show(true)
        report('Checking GitHub Releases…')
      }
      // Attach manual checks to an in-flight startup request.
      if (checking) return
      checking = true
      work(true)
      try {
        const available = await check({ timeout: 60000 })
        if (disposed) {
          await available?.close()
          return
        }
        save('lastCheck', Date.now())
        if (available && (manualRequested || available.version !== read('skip', ''))) {
          set(available)
          show(true)
          report('')
        } else {
          await available?.close()
          report('You’re up to date.')
        }
      } catch {
        if (!disposed) report('Could not check for updates. Check your connection and try again.')
      } finally {
        checking = false
        manualRequested = false
        if (!disposed) work(false)
      }
    }
    const manual = () => find(true)
    window.addEventListener('xen-check', manual)
    find()
    const timer = setInterval(() => find(), 3600000)
    return () => {
      disposed = true
      if (checking) work(false)
      clearInterval(timer)
      window.removeEventListener('xen-check', manual)
    }
  }, [enabled])
  if (!visible || !idle) return null
  const later = () => {
    if (!busy) {
      show(false)
      set(undefined)
      update?.close()
    }
  }
  async function install() {
    if (!update || busy) return
    work(true)
    let total = 0,
      done = 0
    try {
      report('Downloading…')
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') total = event.data.contentLength || 0
        if (event.event === 'Progress') {
          done += event.data.chunkLength
          report(total ? 'Downloading · ' + Math.round((done / total) * 100) + '%' : 'Downloading…')
        }
        if (event.event === 'Finished') report('Verifying signature and installing…')
      })
      await relaunch()
    } catch {
      report('Update failed. Check the connection, signature and install permissions.')
      work(false)
    }
  }
  return (
    <Modal title={'Xen ' + version} close={later}>
      {update && (
        <>
          <h3>Version {update.version} is available</h3>
          <p>{update.body}</p>
        </>
      )}
      <p role="status">{text}</p>
      {update && system && (
        <p>
          Update your system package with the new installer from
          github.com/jeelnadaa/xen/releases/latest.
        </p>
      )}
      <div className="actions">
        {update && !system && (
          <button className="primary" disabled={busy} onClick={install}>
            Update and restart
          </button>
        )}
        {update && (
          <button
            className="link"
            disabled={busy}
            onClick={() => {
              save('skip', update.version)
              later()
            }}
          >
            Skip this version
          </button>
        )}
        <button className="soft" disabled={busy} onClick={later}>
          {update ? 'Later' : 'Close'}
        </button>
      </div>
    </Modal>
  )
}
