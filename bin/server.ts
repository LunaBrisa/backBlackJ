/*
|--------------------------------------------------------------------------
| HTTP server entrypoint
|--------------------------------------------------------------------------
|
| The "server.ts" file is the entrypoint for starting the HTTP server.
| Either you can run this file directly or use the "serve" command to run
| this file and monitor file changes
|
*/

import 'reflect-metadata'
import { Ignitor, prettyPrintError } from '@adonisjs/core'
import SocketService from '#services/socket_service'

/**
 * URL to the application root. AdonisJS need it to resolve
 * paths to file and directories for scaffolding commands
 */
const APP_ROOT = new URL('../', import.meta.url)

/**
 * The importer is used to import files in context of the
 * application.
 */
const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href)
  }
  return import(filePath)
}

try {
  const ignitor = new Ignitor(APP_ROOT, { importer: IMPORTER })
  const httpServer = await ignitor.httpServer()
  
  // Obtener el servidor HTTP de AdonisJS
  const server = await httpServer.start()
  
  // Inicializar Socket.IO con el servidor HTTP nativo
  SocketService.init(server)
  
  console.log(`Server running on port ${process.env.PORT || 3333}`)
  console.log(`Socket.IO initialized`)
} catch (error) {
  process.exitCode = 1
  prettyPrintError(error)
}
