import { useId } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './tasks'
import type { LifeRole } from './visionSchema'

export function RoleInput({ value }: { value?: string }) {
  const id = useId()
  const roles = useLiveQuery(() => db.table<LifeRole>('roles').filter(role => role.on).toArray()) ?? []
  return <><input name="role" list={id} defaultValue={value} />
    <datalist id={id}>{roles.map(role => <option key={role.id} value={role.n} />)}</datalist></>
}
