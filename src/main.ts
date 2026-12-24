import { mount } from 'svelte'
import '@fontsource-variable/jost'
import App from './App.svelte'
import './app.css'

export default mount(App, { target: document.getElementById('app')! })
