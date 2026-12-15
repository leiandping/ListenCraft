import { parentPort, workerData } from 'node:worker_threads'
import { extractPitch } from './pitch'

extractPitch(workerData.ff, workerData.path).then(track => parentPort!.postMessage(track))
