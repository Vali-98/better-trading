export function isPoe2Origin(origin: string) {
    try {
        return ['pathofexile2.com', 'www.pathofexile2.com'].includes(new URL(origin).hostname)
    } catch {
        return false
    }
}
export function isTradeOrigin(origin: string) {
    try {
        const url = new URL(origin)
        return (
            url.protocol === 'https:' &&
            !url.port &&
            !url.username &&
            !url.password &&
            url.origin === origin &&
            [
                'pathofexile.com',
                'www.pathofexile.com',
                'pathofexile2.com',
                'www.pathofexile2.com',
            ].includes(url.hostname)
        )
    } catch {
        return false
    }
}
export function tradeOrigin(version: string) {
    const origin = typeof location !== 'undefined' ? location.origin : ''
    return version === '2' && isTradeOrigin(origin) && isPoe2Origin(origin)
        ? origin
        : 'https://www.pathofexile.com'
}
export function tradePath(version: string, origin: string) {
    return version === '2' && !isPoe2Origin(origin) ? 'trade2' : 'trade'
}
