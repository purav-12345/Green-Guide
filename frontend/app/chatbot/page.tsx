'use client'

import { useState, useRef, useEffect } from 'react'
import axios from 'axios'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Bot, Leaf, Menu, Send, ShoppingCart, User, X } from 'lucide-react'
import { UserButton, useUser } from '@clerk/nextjs'
import { motion } from 'framer-motion'
import Image from 'next/image'
import Link from 'next/link'
import logo from '../../public/images/logo.png'

interface Message {
  user: string
  bot: string
}

export default function Chatbot() {
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const { user } = useUser();

  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight
    }
  }, [messages])

  const handleSendMessage = async () => {
    if (!message.trim()) return

    setIsLoading(true)
    setMessages((prevMessages) => [...prevMessages, { user: message, bot: '' }])

    try {
      const response = await axios.post('http://localhost:5000/chat', { message })
      setMessages((prevMessages) => [
        ...prevMessages.slice(0, -1),
        { user: message, bot: response.data.message },
      ])
      setMessage('')
    } catch (error) {
      console.error('Error sending message:', error)
      setMessages((prevMessages) => [
        ...prevMessages.slice(0, -1),
        { user: message, bot: 'Sorry, I encountered an error. Please try again.' },
      ])
    } finally {
      setIsLoading(false)
    }
  }
  return (
    <div className="min-h-screen w-full" style={{
      backgroundImage: "url('https://files.oaiusercontent.com/file-D3FcbI3YlEglYDYzPyxM3Zuy?se=2024-11-10T07%3A25%3A41Z&sp=r&sv=2024-08-04&sr=b&rscc=max-age%3D604800%2C%20immutable%2C%20private&rscd=attachment%3B%20filename%3D8825a37f-f018-490d-a3ba-2676cb7ce679.webp&sig=hLH7AQrFMt0FxXWpPFf4lptsfgrgmHBbDlMx1edqm4Q%3D')",
      backgroundSize: "cover",
      backgroundPosition: "top",
      backgroundRepeat: "no-repeat",
    }}>
      <header className="text-emerald-600 shadow-md bg-white mb-8">
        <div className="container mx-auto px-4 py-6 flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <Image src={logo} alt="Green Guide" className="w-48" />
            {/* <Leaf className="w-8 h-8" />
            <span className="text-2xl font-bold">Green Guide</span> */}
          </div>
          <nav className="hidden md:flex space-x-6">
            <a href="/home" className="hover:text-emerald-600 text-emerald-700 transition-colors">Home</a>
            <a href="/products" className="hover:text-emerald-600 text-emerald-700 transition-colors">Products</a>
            <a href="/analytics" className="hover:text-emerald-600 text-emerald-700 transition-colors">Analytics</a>
            <a href="/blogs" className="hover:text-emerald-600 text-emerald-700 transition-colors">Blog</a>
            <a href="/chatbot" className="hover:text-emerald-600 text-emerald-700 transition-colors">Green Genie</a>
          </nav>
          <div className="flex items-center space-x-4">
            <Link href="/cart">
              <ShoppingCart className="w-6 h-6 cursor-pointer text-emerald-700 hover:text-emerald-500 transition-colors" />
            </Link>
            <UserButton />
            <Link href="/profile">
              <Button variant="link" className="px-0">
              {user ? (
                <span className="text-emerald-800 font-semibold">{`${user.fullName}`}</span>
              ) : (
                <span className="text-gray-500">Not signed in</span>
              )}
              </Button>
            </Link>
            <button
              className="md:hidden"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
            >
              {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
        {isMenuOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="md:hidden bg-emerald-700 py-4"
          >
            <div className="container mx-auto px-4 flex flex-col space-y-2">
              <a href="/home" className="hover:text-emerald-200 text-white transition-colors">Home</a>
              <a href="/products" className="hover:text-emerald-200 text-white transition-colors">Products</a>
              <a href="/analytics" className="hover:text-emerald-200 text-white transition-colors">Analytics</a>
              <a href="/blogs" className="hover:text-emerald-200 text-white transition-colors">Blog</a>
              <a href="/chatbot" className="hover:text-emerald-200 text-white transition-colors">Green Genie</a>
            </div>
          </motion.nav>
        )}
      </header>
    
    <Card className="w-full max-w-lg mx-auto bg-gradient-to-br from-green-50 to-blue-50 dark:from-green-900 dark:to-blue-900 shadow-xl">
      <CardHeader className="border-b border-green-200 dark:border-green-700">
        <CardTitle className="flex items-center gap-2 text-xl text-green-700 dark:text-green-300">
          <Bot className="h-6 w-6" />
          Green Genie
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4">
        <ScrollArea className="h-[400px] pr-4" ref={scrollAreaRef}>
          {messages.map((msg, idx) => (
            <div key={idx} className="mb-4">
              <div className="flex items-start mb-4 justify-end">
                <div className="bg-blue-100 dark:bg-blue-800 rounded-lg p-2 max-w-[80%]">
                  <p className="text-gray-800 dark:text-gray-200">{msg.user}</p>
                </div>
                <User className="h-6 w-6 ml-2 text-blue-500" />
              </div>
              {msg.bot && (
                <div className="flex items-start justify-start">
                  <Leaf className="h-6 w-6 mr-2 text-green-500" />
                  <div className="bg-green-100 dark:bg-green-800 rounded-lg p-2 max-w-[80%]">
                    <p className="text-gray-800 dark:text-gray-200">{msg.bot}</p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </ScrollArea>
      </CardContent>
      <CardFooter className="border-t border-green-200 dark:border-green-700 p-4">
        <form 
          onSubmit={(e) => {
            e.preventDefault()
            handleSendMessage()
          }} 
          className="flex w-full items-center space-x-2"
        >
          <Input
            type="text"
            placeholder="Ask me any question!"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="flex-grow"
          />
          <Button 
            type="submit" 
            disabled={isLoading || !message.trim()} 
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            <Send className="h-4 w-4 mr-2" />
            Send
          </Button>
        </form>
      </CardFooter>
    </Card>
    </div>
  )
}