import type { BufferGeometry, Mesh } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import roomsUrl from './rooms.bin?url'
import collectionUrl from './collection.bin?url'
import largeTreesUrl from './large-trees.bin?url'

const houses = ['Whale', 'Dome', 'Workshop', 'Tank', 'Druid'] as const
const sites = ['Outpost', 'Keep', 'Inn', 'Crossroads', 'Lake', 'Sluice', 'House', 'Cave', ...houses] as const
export type SiteName = typeof sites[number]
export const views = ['Fire', 'Well', 'Stacks', 'Ruins', 'Dungeon', 'Castle', ...sites] as const
export const isSite = (view: View): view is SiteName => sites.some(name => name === view)
export const isHandmade = (view: View): view is typeof houses[number] => houses.some(name => name === view)
export type View = typeof views[number]
export const hasMotion = (view: View) => view !== 'Dungeon'
export type Model = { name: string; family: 'Trees' | 'Block' | 'Square'; geometry: BufferGeometry }

async function readPack(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok || !response.body) throw new Error('Could not load the Autoroad models.')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const glb = await new Response(stream).arrayBuffer()
  const { scene } = await new GLTFLoader().parseAsync(glb, '')
  return scene.children as Mesh[]
}

export async function loadKit(signal: AbortSignal, url = roomsUrl) {
  const parts = await readPack(url, signal)
  return new Map(parts.map(mesh => [mesh.name, mesh.geometry]))
}

export async function loadModels(signal: AbortSignal, pack: 'collection' | 'large-trees' = 'collection'): Promise<Model[]> {
  const meshes = await readPack(pack === 'collection' ? collectionUrl : largeTreesUrl, signal)
  return meshes.map(mesh => ({ name: mesh.name, geometry: mesh.geometry, family: mesh.userData.family }))
}
