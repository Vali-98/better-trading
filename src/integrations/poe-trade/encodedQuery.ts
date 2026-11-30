import { gunzipSync } from 'fflate'

// Small, synchronous reads for UI summaries and History interception. Unknown or
// oversized data is left alone rather than blocking navigation or allocating freely.
export function readEncodedSearchQuery(
    slug: string,
    limit = 262144
): Record<string, unknown> | undefined {
    try {
        if (!slug.startsWith('H4sI') || slug.length > 65536) return
        const bytes = Uint8Array.from(atob(slug.replace(/-/g, '+').replace(/_/g, '/')), (char) =>
            char.charCodeAt(0)
        )
        if (bytes.length < 18) return
        const size = new DataView(bytes.buffer).getUint32(bytes.length - 4, true)
        if (!size || size > limit) return
        const data = JSON.parse(
            new TextDecoder('utf-8', { fatal: true }).decode(
                gunzipSync(bytes, { out: new Uint8Array(size) })
            )
        )
        const query: unknown = data?.query ?? data
        if (query && typeof query === 'object' && !Array.isArray(query))
            return query as Record<string, unknown>
    } catch {
        // UI metadata is optional; never turn a malformed search into a panel error.
    }
}

export async function decodeSearchQuery(slug: string) {
    const encoded = slug.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    const data = JSON.parse(await new Response(stream).text())
    const query: unknown = data.query ?? data
    if (!query || typeof query !== 'object' || Array.isArray(query))
        throw new Error('Invalid search query')
    return query as Record<string, unknown>
}

export async function encodeSearchQuery(query: Record<string, unknown>) {
    const compressed = new Blob([JSON.stringify(query)])
        .stream()
        .pipeThrough(new CompressionStream('gzip'))
    const bytes = new Uint8Array(await new Response(compressed).arrayBuffer())
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
