import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const binDir = join(root, 'resources', 'bin')
const target = join(binDir, 'rqbit.exe')

const RQBIT_VERSION = 'v9.0.1'
const RQBIT_URL = `https://github.com/ikatson/rqbit/releases/download/${RQBIT_VERSION}/rqbit.exe`
const EXPECTED_SIZE = 12_706_816
const EXPECTED_SHA256 = '2ed683203beca628e0c45f62f99feeef4242cecc3444c8422dfe5b1b6aa38cea'

function sha256OfFile(path) {
  const data = readFileSync(path)
  return createHash('sha256').update(data).digest('hex')
}

function isValidBinary(path) {
  if (!existsSync(path)) {
    return false
  }
  try {
    const stat = statSync(path)
    if (stat.size !== EXPECTED_SIZE) {
      return false
    }
    return sha256OfFile(path) === EXPECTED_SHA256
  } catch {
    return false
  }
}

async function downloadBinary() {
  mkdirSync(binDir, { recursive: true })
  const tempPath = `${target}.download`
  console.log(`正在下载 rqbit ${RQBIT_VERSION}…`)

  const response = await fetch(RQBIT_URL)
  if (!response.ok) {
    throw new Error(`下载 rqbit 失败: HTTP ${response.status}`)
  }

  await pipeline(response.body, createWriteStream(tempPath))

  const hash = sha256OfFile(tempPath)
  if (hash !== EXPECTED_SHA256) {
    throw new Error(`rqbit 校验失败: 期望 ${EXPECTED_SHA256}，实际 ${hash}`)
  }

  const { renameSync } = await import('node:fs')
  renameSync(tempPath, target)
  console.log('rqbit.exe 已就绪')
}

if (isValidBinary(target)) {
  process.exit(0)
}

try {
  await downloadBinary()
} catch (error) {
  console.error(error.message || error)
  process.exit(1)
}
