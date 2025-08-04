import User from '#models/user'
import hash from '@adonisjs/core/services/hash'

interface RegisterData {
  fullName: string
  email: string
  password: string
}

interface LoginData {
  email: string
  password: string
}

class AuthService {
  /**
   * Registrar un nuevo usuario
   */
  async register(data: RegisterData): Promise<{ user: User; token: string }> {
    // Verificar si el email ya existe
    const existingUser = await User.findBy('email', data.email)
    if (existingUser) {
      throw new Error('El email ya está registrado')
    }

    // Crear usuario
    const user = (await User.create({
      fullName: data.fullName,
      email: data.email,
      password: await hash.make(data.password),
    })) as User

    // Generar token usando el sistema de tokens de acceso de AdonisJS
    const token = await User.accessTokens.create(user, ['*'], {
      name: 'auth_token',
      expiresIn: '30 days'
    })

    return { user, token: token.value!.release() }
  }

  /**
   * Iniciar sesión
   */
  async login(data: LoginData): Promise<{ user: User; token: string }> {
    // Buscar usuario por email
    const user = await User.findBy('email', data.email)
    if (!user) {
      throw new Error('Credenciales inválidas')
    }

    // Verificar contraseña
    const isValidPassword = await hash.verify(user.password, data.password)
    if (!isValidPassword) {
      throw new Error('Credenciales inválidas')
    }

    // Generar token
    const token = await User.accessTokens.create(user, ['*'], {
      name: 'auth_token',
      expiresIn: '30 days'
    })

    return { user, token: token.value!.release() }
  }

  /**
   * Cerrar sesión
   */
  async logout(user: any): Promise<void> {
    if (user.currentAccessToken) {
      await User.accessTokens.delete(user, user.currentAccessToken.identifier)
    }
  }
}

export default new AuthService()