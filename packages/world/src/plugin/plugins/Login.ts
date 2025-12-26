import BasePlugin from '../BasePlugin'

import { consts } from '@mammoth/shared/data'
import Errors from '@objects/user/Errors'
import { handleOnce } from '@Decorators'
import { Redis } from '@mammoth/shared'
import { updateWorldPopulation } from '../../World'
import type User from '@objects/user/User'

import type { Element } from 'elementtree'

export default class Login extends BasePlugin {

    events = {
        verChk: this.verChk,
        login: this.login
    }

    @handleOnce
    verChk(user: User, body: Element) {
        const ver = body.find('ver')

        const response = ver && ver.get('v') === consts.version
            ? 'apiOK'
            : 'apiKO'

        user.sendXml(`<msg t="sys"><body action="${response}" r="0"></body></msg>`)
    }

    @handleOnce
    async login(user: User, body: Element) {
        if (this.usersLength >= consts.maxUsers) {
            user.sendError(Errors.ServerFull)
            user.disconnect()
            return
        }

        const isAuthenticated = await this.authenticateUser(user, body)

        if (!isAuthenticated) {
            user.disconnect()
            return
        }

        this.updateUsers(user)

        // We still clear the login key if it exists, just to follow Mammoth's flow
        await Redis.del(`${user.id}:loginkey`)

        user.send('l')
    }

    async authenticateUser(user: User, body: Element) {
        const login = body.find('login')

        if (!login) {
            return false
        }

        const nick = login.find('nick')?.text
        const pword = login.find('pword')?.text

        if (!nick || !pword) {
            return false
        }

        const isLoaded = await user.load(nick.toString())

        if (!isLoaded || user.isBanned) {
            return false
        }

        // DEV HACK: skip Redis loginkey / password verification
        // We assume JOIN did the check (or we don't care for now in local dev)
        return true
    }

    updateUsers(user: User) {
        if (user.id in this.users) {
            this.users[user.id].disconnect()
        }

        this.users[user.id] = user

        updateWorldPopulation(this.usersLength)
    }

}
