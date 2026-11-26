'use client'
import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { BookMarked, ChartColumnStacked, ChartSpline, ChevronRight, Medal, Target, Users } from "lucide-react"
import src from "../public/images/logo.png"
import { useRouter } from "next/navigation"
import { UserButton } from "@clerk/nextjs"
const steps = [
  {
    title: 'Create Your Profile',
    description: 'Share your preferences, values, and shopping habits.',
    icon: '📝', // Emoji as a placeholder for icons
  },
  {
    title: 'Browse and Compare',
    description: 'View products rated on sustainability metrics like carbon footprint and recyclability.',
    icon: '🔍',
  },
  {
    title: 'Shop Smart',
    description: 'Make confident, planet-positive choices for your home, lifestyle, and future.',
    icon: '🛒',
  },
];

export default function LandingPage() {
  const router = useRouter();
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b py-4">
        <div className="container mx-auto flex items-center justify-between px-4">
          <div className="flex items-center space-x-2">
            {/* <div className="h-6 w-6 bg-black"></div>
            <span className="text-lg font-semibold">Green Guide</span> */}
            <Image src={src} alt="Green Guide" className="w-48" />
          </div>
          {/* <nav className="hidden md:flex space-x-6">
            <Link href="#" className="text-md">Projects</Link>
            <Link href="#" className="text-md">News</Link>
            <Link href="#" className="text-md">Campaigns</Link>
          </nav> */}
          <div className="space-x-2">
            <Button variant="default" className="bg-emerald-700 text-white font-medium">Login</Button>
             <Button 
        onClick={() => router.push('/sign-up')} 
        variant="default" 
        className="bg-emerald-700 text-white font-medium"
      >
        Sign Up
      </Button>
      <UserButton/>
          </div>
          {/* <Button variant="default" className="bg-gray-900 text-white">Contact Us</Button> */}
        </div>
      </header>

      <main>
        <section className="container mx-auto px-4 py-12" style={{ 
          backgroundImage: `url(https://images.unsplash.com/photo-1564419320408-38e24e038739?q=80&w=2940&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D)`, 
          backgroundSize: 'cover', 
          backgroundPosition: 'center',
          position: 'relative',
        }}>
        <div className="absolute inset-0 bg-black opacity-70"></div>
          <div className="relative flex flex-col items-center justify-center">
            {/* <div className="absolute -left-4 top-0">
              <div className="size-28 rounded-full bg-emerald-200"></div>
            </div>
            <div className="absolute right-10 top-1/4">
              <div className="size-48 rounded-full bg-emerald-200"></div>
            </div> */}
            <h1 className="text-4xl md:text-6xl font-bold leading-tight max-w-2xl z-100 text-center text-white">
              Join us in the fight for the environment.
            </h1>
            <p className="mt-4 text-slate-200 max-w-lg text-center">
            Welcome to Green Guide, your trusted companion for eco-conscious shopping. 
            Make informed, sustainable choices and discover a world of products that care for you and the planet.
            </p>
            <Button className="mt-8 py-2 bg-emerald-700 text-md hover:bg-green-200 text-white hover:text-black">Learn More</Button>
          </div>
        </section>

        <section className="container mx-auto px-4 py-12">
          <div className="my-8 grid grid-cols-1 md:grid-cols-3 gap-8">
            <Card className="bg-emerald-700 hover:scale-95 hover:bg-emerald-500">
              <CardContent className="p-6">
                <div className="flex justify-between items-center mb-4">
                  <div className="h-12 w-12 bg-white rounded-full flex items-center justify-center">
                  <Users />
                  </div>
                  <ChevronRight className="h-6 w-6 text-white" />
                </div>
                <h2 className="text-2xl font-bold mb-2 text-white">Personalized Recommendations</h2>
                <p className="text-sm text-gray-100">Get tailored suggestions based on your preferences and shopping history.</p>
              </CardContent>
            </Card>

            <Card className="bg-gray-100 hover:scale-95 hover:bg-gray-300">
              <CardContent className="p-6">
                <div className="flex justify-between items-center mb-4">
                  <div className="h-12 w-12 bg-white rounded-full flex items-center justify-center">
                  <Medal />
                  </div>
                  <ChevronRight className="h-6 w-6 text-gray-400" />
                </div>
                <h2 className="text-2xl font-bold mb-2">Keep a track of your Eco-Score</h2>
                <p className="text-sm text-gray-600">Get rewards and brouchers based on your eco score.</p>
              </CardContent>
            </Card>

            <Card className="bg-emerald-700 hover:scale-95 hover:bg-emerald-500">
              <CardContent className="p-6">
                <div className="flex justify-between items-center mb-4">
                  <div className="h-12 w-12 bg-white rounded-full flex items-center justify-center">
                  <ChartSpline />
                  </div>
                  <ChevronRight className="h-6 w-6 text-white" />
                </div>
                <h2 className="text-2xl font-bold mb-2 text-white">Lifecycle Analysis Data</h2>
                <p className="text-sm text-gray-100">Understand the environmental impact of your choices through comprehensive product lifecycle analysis.</p>
              </CardContent>
            </Card>

            <Card className="bg-gray-100 hover:scale-95 hover:bg-gray-300">
              <CardContent className="p-6">
                <div className="flex justify-between items-center mb-4">
                  <div className="h-12 w-12 bg-white rounded-full flex items-center justify-center">
                  <Target />
                  </div>
                  <ChevronRight className="h-6 w-6 text-gray-400" />
                </div>
                <h2 className="text-2xl font-bold mb-2">Ethical Product Insights</h2>
                <p className="text-sm text-gray-600">Discover brands that prioritize fair trade, ethical labor practices, and sustainability.</p>
              </CardContent>
            </Card>

            <Card className="bg-emerald-700 hover:scale-95 hover:bg-emerald-500">
              <CardContent className="p-6">
                <div className="flex justify-between items-center mb-4">
                  <div className="h-12 w-12 bg-white rounded-full flex items-center justify-center">
                    <BookMarked />
                  </div>
                  <ChevronRight className="h-6 w-6 text-white" />
                </div>
                <h2 className="text-2xl font-bold mb-2 text-white">Educational Tools</h2>
                <p className="text-sm text-gray-100">Learn about sustainable practices and how to reduce your carbon footprint while shopping.</p>
              </CardContent>
            </Card>

            <Card className="bg-gray-100 hover:scale-95 hover:bg-gray-300">
              <CardContent className="p-6">
                <div className="flex justify-between items-center mb-4">
                  <div className="h-12 w-12 bg-white rounded-full flex items-center justify-center">
                  <ChartColumnStacked />
                  </div>
                  <ChevronRight className="h-6 w-6 text-gray-400" />
                </div>
                <h2 className="text-2xl font-bold mb-2">Comparison Tool</h2>
                <p className="text-sm text-gray-600">Compare products side by side based on eco-friendliness, durability, and more.</p>
              </CardContent>
            </Card>

            {/* <Card className="relative overflow-hidden">
              <Image
                src="/placeholder.svg?height=300&width=400"
                alt="People planting trees"
                width={400}
                height={300}
                className="object-cover w-full h-full"
              />
              <div className="absolute inset-0 bg-black bg-opacity-40 flex items-center justify-center">
                <div className="text-white text-center">
                  <h3 className="font-semibold mb-2">Ethical Product Insights</h3>
                  <p className="text-sm">Discover brands that prioritize fair trade, ethical labor practices, and sustainability.</p>
                </div>
              </div>
            </Card> */}
          </div>
        </section>

        <section className="bg-emerald-700 py-20" style={{
          backgroundImage: `url(https://images.unsplash.com/photo-1636116305751-dd062664d4a7?w=800&auto=format&fit=crop&q=60&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxzZWFyY2h8MTh8fGVjbyUyMHN1c3RhaW5hYmtlfGVufDB8fDB8fHww)`,
          backgroundSize: 'cover',
          backgroundPosition: 'bottom',
        }}>
          <div className="container mx-auto px-4">
            <div className="flex justify-between items-center">
              <h2 className="text-3xl font-bold max-w-lg text-white">We strive to protect nature for future generations.</h2>
              {/* <div className="space-x-4">
                <Button variant="default" className="bg-emerald-600 text-white py-4 font-semibold">About Us</Button>
                <Button variant="outline" className="text-md">View Campaigns</Button>
              </div> */}
            </div>
          </div>
        </section>

        <section className="text-white py-8 bg-white">
          <div className="container mx-auto px-4">
            {/* <div className="flex items-center justify-center space-x-4 text-center">
              <h2 className="text-4xl font-bold text-emerald-700">GREEN CAMPAIGN</h2>
            </div> */}
            <div style={containerStyle}>
            <h2 className="text-4xl font-bold text-emerald-700 text-center mb-8">How It Works</h2>
            <div style={workflowStyle}>
              {steps.map((step, index) => (
                <div key={index} style={stepStyle}>
                  <div style={iconStyle}>{step.icon}</div>
                  <h3 style={titleStyle}>{step.title}</h3>
                  <p style={descriptionStyle}>{step.description}</p>
                </div>
              ))}
            </div>
            </div>
          </div>
        </section>

        <section className="container mx-auto py-12 text-center bg-emerald-700">
          <div className="inline-block bg-white rounded-full px-6 py-2 text-xl mb-4 text-emerald-600s">Why Choose Green Guide?</div>
          <p className="text-xl text-white font-medium mt-4 mb-8 px-12">
            Green Guide isn&apos;t just a shopping tool; it&apos;s a movement toward a more sustainable world. By making eco-conscious choices easy, accessible, and educational, 
            we empower you to shop responsibly and promote brands that prioritize environmental well-being.
          </p>
        </section>
      </main>

      <footer className="bg-gray-100 py-4">
        <div className="container mx-auto px-4">
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-600">© 2024 Green Guide. All rights reserved.</span>
            <div className="flex space-x-4">
              {["Green The Planet", "Green The Planet", "Green The Planet", "Green The Planet", "Green The Planet", "Green The Planet"].map((item, index) => (
                <span key={index} className="text-xs text-gray-500">{item}</span>
              ))}
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

const containerStyle = {
  //textAlign: 'center',
  padding: '2rem',
};

const workflowStyle = {
  display: 'flex',
  justifyContent: 'space-around',
  marginTop: '1rem',
};

const stepStyle = {
  width: '400px',
  padding: '1rem',
  margin: '1rem',
  border: '2px solid #e0e0e0',
  borderRadius: '10px',
  boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)',
  backgroundColor: '#022c22',
  // textAlign: 'center',
};

const iconStyle = {
  fontSize: '3rem',
  marginBottom: '0.5rem',
};

const titleStyle = {
  fontSize: '1.5rem',
  color: '#fff',
};

const descriptionStyle = {
  fontSize: '1rem',
  color: '#f1f5f9',
};
