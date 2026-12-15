import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './style.css'
import './panels.css'
import './reader.css'
import './responsive.css'
import './translations.css'
import './trailer.css'
import './store.css'
import './starpage.css'

if (location.pathname.endsWith('/fog.html')) {
  history.replaceState(null,'',new URL('./?sample=fog',location.href))
}
createRoot(document.getElementById('root')!).render(<App/>)
