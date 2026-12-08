import { useEffect, useState } from 'react'
import type { Mic, OutboardGear, Preamp } from '@shared/types/entities'
import { guessManufacturer } from '@shared/constants/manufacturers'
import { stripManufacturerPrefix } from '@shared/utils/manufacturerPrefix'
import { useGearCatalogueSuggestions } from '@renderer/state/useGearCatalogueSuggestions'
import { useModelSuggestions } from '@renderer/state/useModelSuggestions'
import SuggestInput from '@renderer/components/SuggestInput'
import { useCatalogStoreState } from '@renderer/state/catalogStoreContext'
import { listMotion } from '@renderer/utils/motion'

function SessionMicsSection({
  setupId,
  manufacturerSuggestions,
  catalogueMics
}: {
  setupId: number
  manufacturerSuggestions: string[]
  catalogueMics: Mic[]
}): JSX.Element {
  const [mics, setMics] = useState<Mic[]>([])
  const [name, setName] = useState('')
  const [manufacturer, setManufacturer] = useState('')
  const [category, setCategory] = useState('')
  const [quantity, setQuantity] = useState('1')
  const modelSuggestions = useModelSuggestions(catalogueMics, manufacturer)
  const refreshCatalog = useCatalogStoreState((s) => s.reload)

  function reload(): void {
    window.api.mics.listSetupGear(setupId).then(setMics)
    // The pickers read a separate catalogue store that nothing else invalidates — without this,
    // gear added here doesn't reach the mic/outboard/preamp dropdowns until the setup is reopened.
    void refreshCatalog()
  }

  useEffect(reload, [setupId])

  function handleNameBlur(): void {
    if (!manufacturer.trim() && name.trim()) {
      setManufacturer(guessManufacturer(name) ?? '')
    }
  }

  async function add(): Promise<void> {
    if (!name.trim()) return
    const trimmedManufacturer = manufacturer.trim() || null
    const finalName = trimmedManufacturer ? stripManufacturerPrefix(name.trim(), trimmedManufacturer) : name.trim()
    await window.api.mics.upsert({
      poolType: 'setup',
      studioId: null,
      buildingId: null,
      setupId,
      name: finalName,
      manufacturer: trimmedManufacturer,
      category: category.trim() || null,
      notes: null,
      quantity: Math.max(1, Number(quantity) || 1)
    })
    setName('')
    setManufacturer('')
    setCategory('')
    setQuantity('1')
    reload()
  }

  function patchMic(id: number, patch: Partial<Mic>): void {
    setMics((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  }

  async function updateQuantity(mic: Mic, newQuantity: number): Promise<void> {
    const quantity = Math.max(1, newQuantity)
    patchMic(mic.id, { quantity })
    await window.api.mics.upsert({ ...mic, quantity })
    await refreshCatalog()
  }

  async function updateManufacturer(mic: Mic, newManufacturer: string): Promise<void> {
    const manufacturer = newManufacturer || null
    patchMic(mic.id, { manufacturer })
    await window.api.mics.upsert({ ...mic, manufacturer })
    await refreshCatalog()
  }

  async function updateName(mic: Mic, newName: string): Promise<void> {
    if (!newName.trim()) return
    patchMic(mic.id, { name: newName })
    await window.api.mics.upsert({ ...mic, name: newName.trim() })
    await refreshCatalog()
  }

  async function remove(id: number): Promise<void> {
    await window.api.mics.remove(id)
    reload()
  }

  return (
    <div>
      <div className="section-title" style={{ marginTop: 0 }}>
        Mics
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Manufacturer</th>
            <th scope="col">Name</th>
            <th scope="col">Category</th>
            <th scope="col">Qty</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody ref={listMotion}>
          {mics.map((m) => (
            <tr key={m.id}>
              <td>
                <input value={m.manufacturer ?? ''} onChange={(e) => updateManufacturer(m, e.target.value)} />
              </td>
              <td>
                <input value={m.name} onChange={(e) => updateName(m, e.target.value)} />
              </td>
              <td className="data-table-text">{m.category}</td>
              <td style={{ maxWidth: 70 }}>
                <input
                  type="number"
                  min={1}
                  value={m.quantity}
                  onChange={(e) => updateQuantity(m, Number(e.target.value))}
                />
              </td>
              <td>
                <button className="btn small danger" onClick={() => remove(m.id)}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {mics.length === 0 && <div className="empty-state">No borrowed mics for this session yet.</div>}

      <div className="inline-form">
        <SuggestInput
          placeholder="Manufacturer"
          value={manufacturer}
          onChange={(v) => setManufacturer(v)} suggestions={manufacturerSuggestions} />
        <SuggestInput
          placeholder="Mic name"
          value={name}
          onChange={(v) => setName(v)}
          onBlur={handleNameBlur} suggestions={modelSuggestions} />
        <input placeholder="Category (optional)" value={category} onChange={(e) => setCategory(e.target.value)} />
        <input
          type="number"
          min={1}
          style={{ width: 70 }}
          title="Quantity"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn primary" onClick={add}>
          Add mic
        </button>
      </div>
    </div>
  )
}

function SessionOutboardSection({
  setupId,
  manufacturerSuggestions,
  catalogueOutboard
}: {
  setupId: number
  manufacturerSuggestions: string[]
  catalogueOutboard: OutboardGear[]
}): JSX.Element {
  const [gear, setGear] = useState<OutboardGear[]>([])
  const [name, setName] = useState('')
  const [manufacturer, setManufacturer] = useState('')
  const [category, setCategory] = useState('')
  const [quantity, setQuantity] = useState('1')
  const modelSuggestions = useModelSuggestions(catalogueOutboard, manufacturer)
  const refreshCatalog = useCatalogStoreState((s) => s.reload)

  function reload(): void {
    window.api.outboard.listSetupGear(setupId).then(setGear)
    void refreshCatalog()
  }

  useEffect(reload, [setupId])

  function handleNameBlur(): void {
    if (!manufacturer.trim() && name.trim()) {
      setManufacturer(guessManufacturer(name) ?? '')
    }
  }

  async function add(): Promise<void> {
    if (!name.trim()) return
    const trimmedManufacturer = manufacturer.trim() || null
    const finalName = trimmedManufacturer ? stripManufacturerPrefix(name.trim(), trimmedManufacturer) : name.trim()
    await window.api.outboard.upsert({
      poolType: 'setup',
      studioId: null,
      buildingId: null,
      setupId,
      name: finalName,
      manufacturer: trimmedManufacturer,
      category: category.trim() || null,
      notes: null,
      quantity: Math.max(1, Number(quantity) || 1)
    })
    setName('')
    setManufacturer('')
    setCategory('')
    setQuantity('1')
    reload()
  }

  function patchGear(id: number, patch: Partial<OutboardGear>): void {
    setGear((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)))
  }

  async function updateQuantity(item: OutboardGear, newQuantity: number): Promise<void> {
    const quantity = Math.max(1, newQuantity)
    patchGear(item.id, { quantity })
    await window.api.outboard.upsert({ ...item, quantity })
    await refreshCatalog()
  }

  async function updateManufacturer(item: OutboardGear, newManufacturer: string): Promise<void> {
    const manufacturer = newManufacturer || null
    patchGear(item.id, { manufacturer })
    await window.api.outboard.upsert({ ...item, manufacturer })
    await refreshCatalog()
  }

  async function updateName(item: OutboardGear, newName: string): Promise<void> {
    if (!newName.trim()) return
    patchGear(item.id, { name: newName })
    await window.api.outboard.upsert({ ...item, name: newName.trim() })
    await refreshCatalog()
  }

  async function remove(id: number): Promise<void> {
    await window.api.outboard.remove(id)
    reload()
  }

  return (
    <div>
      <div className="section-title">Outboard gear</div>
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Manufacturer</th>
            <th scope="col">Name</th>
            <th scope="col">Category</th>
            <th scope="col">Qty</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody ref={listMotion}>
          {gear.map((g) => (
            <tr key={g.id}>
              <td>
                <input value={g.manufacturer ?? ''} onChange={(e) => updateManufacturer(g, e.target.value)} />
              </td>
              <td>
                <input value={g.name} onChange={(e) => updateName(g, e.target.value)} />
              </td>
              <td className="data-table-text">{g.category}</td>
              <td style={{ maxWidth: 70 }}>
                <input
                  type="number"
                  min={1}
                  value={g.quantity}
                  onChange={(e) => updateQuantity(g, Number(e.target.value))}
                />
              </td>
              <td>
                <button className="btn small danger" onClick={() => remove(g.id)}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {gear.length === 0 && <div className="empty-state">No borrowed outboard gear for this session yet.</div>}

      <div className="inline-form">
        <SuggestInput
          placeholder="Manufacturer"
          value={manufacturer}
          onChange={(v) => setManufacturer(v)} suggestions={manufacturerSuggestions} />
        <SuggestInput
          placeholder="Gear name (e.g. 1176 Compressor)"
          value={name}
          onChange={(v) => setName(v)}
          onBlur={handleNameBlur} suggestions={modelSuggestions} />
        <input placeholder="Category (optional)" value={category} onChange={(e) => setCategory(e.target.value)} />
        <input
          type="number"
          min={1}
          style={{ width: 70 }}
          title="Quantity"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn primary" onClick={add}>
          Add gear
        </button>
      </div>
    </div>
  )
}

function SessionPreampsSection({
  setupId,
  manufacturerSuggestions,
  cataloguePreamps
}: {
  setupId: number
  manufacturerSuggestions: string[]
  cataloguePreamps: Preamp[]
}): JSX.Element {
  const [preamps, setPreamps] = useState<Preamp[]>([])
  const [name, setName] = useState('')
  const [manufacturer, setManufacturer] = useState('')
  const [category, setCategory] = useState('')
  const [channels, setChannels] = useState('1')
  const modelSuggestions = useModelSuggestions(cataloguePreamps, manufacturer)
  const refreshCatalog = useCatalogStoreState((s) => s.reload)

  function reload(): void {
    window.api.preamps.listSetupGear(setupId).then(setPreamps)
    void refreshCatalog()
  }

  useEffect(reload, [setupId])

  function handleNameBlur(): void {
    if (!manufacturer.trim() && name.trim()) {
      setManufacturer(guessManufacturer(name) ?? '')
    }
  }

  async function add(): Promise<void> {
    if (!name.trim()) return
    const trimmedManufacturer = manufacturer.trim() || null
    const finalName = trimmedManufacturer ? stripManufacturerPrefix(name.trim(), trimmedManufacturer) : name.trim()
    await window.api.preamps.upsert({
      poolType: 'setup',
      studioId: null,
      buildingId: null,
      setupId,
      name: finalName,
      manufacturer: trimmedManufacturer,
      category: category.trim() || null,
      notes: null,
      channels: Math.max(1, Number(channels) || 1)
    })
    setName('')
    setManufacturer('')
    setCategory('')
    setChannels('1')
    reload()
  }

  function patchPreamp(id: number, patch: Partial<Preamp>): void {
    setPreamps((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }

  async function updateChannels(preamp: Preamp, newChannels: number): Promise<void> {
    const channels = Math.max(1, newChannels)
    patchPreamp(preamp.id, { channels })
    await window.api.preamps.upsert({ ...preamp, channels })
    await refreshCatalog()
  }

  async function updateManufacturer(preamp: Preamp, newManufacturer: string): Promise<void> {
    const manufacturer = newManufacturer || null
    patchPreamp(preamp.id, { manufacturer })
    await window.api.preamps.upsert({ ...preamp, manufacturer })
    await refreshCatalog()
  }

  async function updateName(preamp: Preamp, newName: string): Promise<void> {
    if (!newName.trim()) return
    patchPreamp(preamp.id, { name: newName })
    await window.api.preamps.upsert({ ...preamp, name: newName.trim() })
    await refreshCatalog()
  }

  async function remove(id: number): Promise<void> {
    await window.api.preamps.remove(id)
    reload()
  }

  return (
    <div>
      <div className="section-title">Preamps</div>
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Manufacturer</th>
            <th scope="col">Name</th>
            <th scope="col">Category</th>
            <th scope="col">Channels</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody ref={listMotion}>
          {preamps.map((p) => (
            <tr key={p.id}>
              <td>
                <input value={p.manufacturer ?? ''} onChange={(e) => updateManufacturer(p, e.target.value)} />
              </td>
              <td>
                <input value={p.name} onChange={(e) => updateName(p, e.target.value)} />
              </td>
              <td className="data-table-text">{p.category}</td>
              <td style={{ maxWidth: 70 }}>
                <input
                  type="number"
                  min={1}
                  value={p.channels}
                  onChange={(e) => updateChannels(p, Number(e.target.value))}
                />
              </td>
              <td>
                <button className="btn small danger" onClick={() => remove(p.id)}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {preamps.length === 0 && <div className="empty-state">No borrowed preamps for this session yet.</div>}

      <div className="inline-form">
        <SuggestInput
          placeholder="Manufacturer"
          value={manufacturer}
          onChange={(v) => setManufacturer(v)} suggestions={manufacturerSuggestions} />
        <SuggestInput
          placeholder="Preamp name (e.g. 8-channel)"
          value={name}
          onChange={(v) => setName(v)}
          onBlur={handleNameBlur} suggestions={modelSuggestions} />
        <input placeholder="Category (optional)" value={category} onChange={(e) => setCategory(e.target.value)} />
        <input
          type="number"
          min={1}
          style={{ width: 70 }}
          title="Channels"
          value={channels}
          onChange={(e) => setChannels(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn primary" onClick={add}>
          Add preamp
        </button>
      </div>
    </div>
  )
}

interface Props {
  setupId: number
}

/** Gear specific to this one session (e.g. borrowed items) — not saved to the studio's
 *  permanent locker and not visible in any other setup. Embedded as the "Session Gear" tab of
 *  SetupSettingsPage, which supplies the shared page shell. */
export default function SetupGearLocker({ setupId }: Props): JSX.Element {
  const { manufacturers, mics, outboard, preamps } = useGearCatalogueSuggestions()

  return (
    <div>
      <p className="card-sub" style={{ marginTop: 0 }}>
        Gear for this session only — e.g. borrowed mics, outboard, or a preamp. Not saved to the studio's locker and
        won't show up in any other setup.
      </p>
      <SessionMicsSection setupId={setupId} manufacturerSuggestions={manufacturers} catalogueMics={mics} />
      <SessionOutboardSection setupId={setupId} manufacturerSuggestions={manufacturers} catalogueOutboard={outboard} />
      <SessionPreampsSection setupId={setupId} manufacturerSuggestions={manufacturers} cataloguePreamps={preamps} />
    </div>
  )
}
