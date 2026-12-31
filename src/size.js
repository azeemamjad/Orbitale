// Use decimal megabytes, including the soundtrack and MP4 sample tables.
export const byteLimit=10_000_000
export const compactHeight=seconds=>seconds===15?1080:720

export async function fitVideo(seconds,audioBytes,encode,signal){
  const budget=9_400_000-audioBytes-100_000
  let bitrate=Math.floor(budget*8/seconds)
  for(let attempt=0;attempt<3;attempt++){
    signal.throwIfAborted()
    const file=await encode(bitrate,attempt)
    signal.throwIfAborted()
    if(file.size<byteLimit)return file
    // Some encoders overshoot on high-motion or very detailed footage.
    const actualVideoBytes=file.size-audioBytes
    bitrate=Math.floor(bitrate*budget/actualVideoBytes*.9)
  }
  return null
}
