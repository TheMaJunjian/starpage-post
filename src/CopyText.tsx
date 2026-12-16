import { useRef } from 'react'
import { ChevronDown, Download } from 'lucide-react'
import { CopyButton } from './ui.tsx'
import { downloadBlob } from './library.ts'

type Props = {text:string;label:string;download:string;file?:string;filename?:string}
export function CopyText({text,label,download,file,filename='starpage-update.txt'}:Props) {
  const more=useRef<HTMLDetailsElement>(null)
  const box=useRef<HTMLTextAreaElement>(null)
  return <>
    <CopyButton text={text} label={'复制'+label} className="ink-button" onFail={()=>{
      if(more.current) more.current.open=true
      box.current?.focus()
      box.current?.select()
    }}/>
    <details ref={more}>
      <summary>查看{label}<ChevronDown size={15}/></summary>
      <textarea ref={box} aria-label={label} readOnly value={text} rows={9}/>
      {file ? <a className="link" href={file} download><Download size={15}/>{download}</a> :
        <button type="button" className="link" onClick={()=>
          downloadBlob(new Blob([text],{type:'text/plain;charset=utf-8'}),filename)}>
          <Download size={15}/>{download}
        </button>}
    </details>
  </>
}
