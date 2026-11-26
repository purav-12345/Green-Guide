'use client'
import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'

export default function Questionnaire() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const { user } = useUser();
  const name = user?.fullName || '';
  const email = user?.primaryEmailAddress?.emailAddress || '';
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    rawMaterial: 3,
    manufacturing: 3,
    transportation: 3,
    usage: 3,
    disposal: 3,
    carbonFootprint: 3,
    waterFootprint: 3,
    categories: []
  })

  const categories = [
    'General Household', 'Home Maintenance', 'Stationery', 'Clothing', 
    'Food & Dining', 'Beauty & Personal Care', 'Gardening', 'Pet Supplies',
    'Kitchen', 'Office Supplies', 'Travel', 'Sports', 'Crafts', 'Backyard & Environment'
  ]

  const questions = [
    { name: 'rawMaterial', label: 'How important are natural or organic ingredients/materials to you?' },
    { name: 'manufacturing', label: 'How much do you value brands that are transparent about their practices or use local manufacturing?' },
    { name: 'transportation', label: 'How important is it that products are sourced close to you?' },
    { name: 'usage', label: 'How much do you prioritize product energy/resource efficiency?' },
    { name: 'disposal', label: 'How important is the ease of disposal/recyclability to you?' },
    { name: 'carbonFootprint', label: 'How willing are you to pay more for low-carbon products?' },
    { name: 'waterFootprint', label: 'How aware are you of water footprint in products?' }
  ]

  const handleChange = (e: any) => {
    const { name, value, type, checked } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' 
                ? checked 
                  ? [...prev.categories, value]
                  : prev.categories.filter(cat => cat !== value)
                : value
    }))
  }

  const handleSubmit = async (e: any) => {
    e.preventDefault()
    if (formData.categories.length === 0) {
      alert("Please select at least one category.");
      return;
    }

    const updatedFormData = {
      ...formData,
      name: name,
      email: email
    }


    try {
      const response = await fetch('http://localhost:5000/api/signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedFormData),
      });

      if (response.ok) {
        const data = await response.json();
        alert("Thank you for completing the questionnaire!");
        console.log('Response:', data);
        router.push('/home');
      } else {
        const errorData = await response.json();
        alert(`Error: ${errorData.message}`);
      }
    } catch (error) {
      console.error('Error submitting form:', error);
      alert('An error occurred while submitting your data.');
    }
  }
  
  const nextStep = () => setStep(s => Math.min(s + 1, questions.length + 2))
  const prevStep = () => setStep(s => Math.max(s - 1, 1))

  const renderStep = () => {
    switch (step) {
      case questions.length + 1:
        return (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-emerald-700">Preferred Categories</h2>
            <div className="grid grid-cols-2 gap-4">
              {categories.map((category, idx) => (
                <label key={idx} className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    name="categories"
                    value={category}
                    checked={formData.categories.includes(category)}
                    onChange={handleChange}
                    className="rounded border-emerald-300 text-emerald-600 shadow-sm focus:border-emerald-300 focus:ring focus:ring-offset-0 focus:ring-emerald-200 focus:ring-opacity-50"
                  />
                  <span className="text-sm text-emerald-700">{category}</span>
                </label>
              ))}
            </div>
          </div>
        )
      default:
        const question = questions[step - 1]
        return (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-emerald-700">Question {step} of {questions.length}</h2>
            <p className="text-emerald-600">{question.label}</p>
            <input
              type="range"
              name={question.name}
              min="1"
              max="5"
              value={formData[question.name]}
              onChange={handleChange}
              className="w-full"
            />
            <div className="flex justify-between text-emerald-600">
              <span>Not important</span>
              <span>Very important</span>
            </div>
          </div>
        )
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8" style={{
      backgroundImage: 'url("https://media.istockphoto.com/id/1343774494/photo/a-bulb-shaped-lake-in-the-middle-of-a-lush-forest-symbolizing-fresh-ideas-inventiveness-and.webp?a=1&b=1&s=612x612&w=0&k=20&c=pIlDIgJimk7QZ2d2EDO_w-fwG-nYeAlNPnv7rIZamec=")',
      backgroundSize: 'cover',
      backgroundPosition: 'center'
    }}>
      <div className="absolute inset-0 bg-black opacity-70"></div>
      <div className="relative max-w-xl w-full space-y-8 bg-white p-8 rounded-xl shadow-md">
        <div>
          <h1 className="text-3xl font-extrabold text-center text-emerald-600">Eco-Friendly Preferences</h1>
          <p className="mt-2 text-center text-emerald-500">Help us understand your eco-friendly product preferences</p>
        </div>
        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          {renderStep()}
          <div className="flex justify-between mt-8">
            <button
              type="button"
              onClick={prevStep}
              disabled={step === 1}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-emerald-700 bg-emerald-100 hover:bg-emerald-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-5 w-5 mr-2" />
              Previous
            </button>
            {step < questions.length + 1 ? (
              <button
                type="button"
                onClick={nextStep}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500"
              >
                Next
                <ChevronRight className="h-5 w-5 ml-2" />
              </button>
            ) : (
              <button
                type="submit"
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500"
              >
                Submit
              </button>
            )}
          </div>
        </form>
        <div className="mt-4">
          <div className="relative pt-1">
            <div className="flex mb-2 items-center justify-between">
              <div>
                <span className="text-xs font-semibold inline-block py-1 px-2 uppercase rounded-full text-emerald-600 bg-emerald-200">
                  Progress
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs font-semibold inline-block text-emerald-600">
                  {Math.round((step / (questions.length + 1)) * 100)}%
                </span>
              </div>
            </div>
            <div className="overflow-hidden h-2 mb-4 text-xs flex rounded bg-emerald-200">
              <motion.div 
                style={{ width: `${(step / (questions.length + 1)) * 100}%` }}
                className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-emerald-500"
                initial={{ width: 0 }}
                animate={{ width: `${(step / (questions.length + 1)) * 100}%` }}
                transition={{ duration: 0.5 }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}