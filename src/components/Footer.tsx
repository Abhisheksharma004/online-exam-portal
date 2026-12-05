"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";

interface FooterProps {
  onSelectExam?: (keyword: string) => void;
}

const POPULAR_EXAMS = [
  { label: "SSC CGL & CHSL 2026", keyword: "SSC" },
  { label: "RRB NTPC & Group D", keyword: "Railway" },
  { label: "IBPS PO & Clerk", keyword: "Bank" },
  { label: "CTET & State Teacher Eligibility", keyword: "Teach" },
  { label: "State Police & Defense", keyword: "Defense" },
];

export default function Footer({ onSelectExam }: FooterProps) {
  const [legalModal, setLegalModal] = useState<"privacy" | "terms" | null>(null);

  return (
    <footer className="bg-white border-t border-red-200 pt-12 pb-8 text-gray-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Col 1: Brand */}
          <div className="space-y-3">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 flex items-center justify-center shrink-0">
                <Image
                  src="/logo.png"
                  alt="Your Exams Test Logo"
                  width={34}
                  height={34}
                  className="w-8 h-8 object-contain"
                />
              </div>
              <span className="text-xl font-black text-gray-900">
                Your Exams <span className="text-red-600">Test</span>
              </span>
            </Link>
            <p className="text-xs text-gray-500 leading-relaxed">
              India&apos;s leading online examination and mock test platform, dedicated to
              empowering aspirants to succeed in competitive government exams.
            </p>
          </div>

          {/* Col 2: Quick Links */}
          <div>
            <h4 className="font-bold text-gray-900 text-sm mb-3">Quick Navigation</h4>
            <ul className="space-y-2 text-xs">
              <li>
                <a href="#mock-tests" className="hover:text-red-600 transition">
                  All Mock Tests
                </a>
              </li>
              <li>
                <a href="#categories" className="hover:text-red-600 transition">
                  Exam Categories
                </a>
              </li>
              <li>
                <a href="#live-cbt" className="hover:text-red-600 transition">
                  CBT Simulator
                </a>
              </li>
              <li>
                <a href="#features" className="hover:text-red-600 transition">
                  Features
                </a>
              </li>
              <li>
                <a href="#faqs" className="hover:text-red-600 transition">
                  FAQs
                </a>
              </li>
              <li>
                <Link href="/admin" className="hover:text-red-600 transition text-gray-400">
                  Admin Portal
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Popular Exams */}
          <div>
            <h4 className="font-bold text-gray-900 text-sm mb-3">Popular Exams</h4>
            <ul className="space-y-2 text-xs">
              {POPULAR_EXAMS.map((exam) => (
                <li key={exam.keyword}>
                  <button
                    type="button"
                    onClick={() => onSelectExam?.(exam.keyword)}
                    className="hover:text-red-600 cursor-pointer text-left transition"
                  >
                    {exam.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4: Contact & Help */}
          <div>
            <h4 className="font-bold text-gray-900 text-sm mb-3">Support &amp; Contact</h4>
            <ul className="space-y-2 text-xs text-gray-500">
              <li>Email: support@yourexamstest.com</li>
              <li>Helpline: +91 98765 43210</li>
              <li>Hours: Mon - Sat (9:00 AM to 7:00 PM IST)</li>
              <li className="pt-2">
                <span className="inline-block bg-red-100 text-red-700 font-bold px-2.5 py-1 rounded-md text-[11px]">
                  24x7 Technical Support Available
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-red-100 text-center text-xs text-gray-400 flex flex-col sm:flex-row justify-between items-center gap-2">
          <div>
            © 2026 <strong>Your Exams Test</strong>. All Rights Reserved.
          </div>
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setLegalModal("privacy")}
              className="hover:text-red-600 cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal("terms")}
              className="hover:text-red-600 cursor-pointer"
            >
              Terms of Service
            </button>
          </div>
        </div>
      </div>

      {legalModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 sm:p-6 border border-red-100 shadow-xl space-y-3 text-xs text-gray-600">
            <div className="flex items-center justify-between pb-2.5 border-b border-gray-100">
              <h3 className="text-base font-black text-gray-900">
                {legalModal === "privacy" ? "Privacy Policy" : "Terms of Service"}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="text-gray-400 hover:text-red-600 font-bold text-lg cursor-pointer"
                aria-label="Close modal"
              >
                &times;
              </button>
            </div>
            {legalModal === "privacy" ? (
              <div className="space-y-2 leading-relaxed">
                <p>
                  Your Exams Test collects only the registration details (name, email, phone, and target exam) required to manage your student profile, test enrollments, and All India Rank scorecards.
                </p>
                <p>
                  Passwords are securely hashed before storage, and your exam attempt records are accessible only through your authenticated student session.
                </p>
              </div>
            ) : (
              <div className="space-y-2 leading-relaxed">
                <p>
                  All mock test papers, bilingual questions, and solutions on Your Exams Test are provided for competitive examination practice and self-evaluation.
                </p>
                <p>
                  Unfair automated scraping, multiple impersonated test submissions, or unauthorized redistribution of question banks is prohibited.
                </p>
              </div>
            )}
            <div className="pt-2 flex justify-end border-t border-gray-100">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
